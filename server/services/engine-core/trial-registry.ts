/**
 * TRIAL REGISTRY — engine-core (Phase 0)
 * ------------------------------------------------------------------
 * The engine's institutional memory. Its one job: make the engine
 * honest. Every experiment (trial) is registered BEFORE it is run,
 * with the exact purged split it will be evaluated on. Outcomes are
 * recorded as decisions. Dead hypotheses stay dead: the graveyard
 * blocks re-registration of an identical (family, hypothesis,
 * params) — the cure for data-mining amnesia.
 *
 * Two payoffs, both quantified:
 *   1. nTrials — the N in the Deflated Sharpe Ratio. Without a
 *      registry you cannot correct for multiple testing, because
 *      you do not know how many times you tried.
 *   2. A champion/challenger audit trail: what ran, what beat what,
 *      what was killed and why.
 *
 * Storage: append-only JSONL (one JSON event per line) at
 *   db/engine/trials.jsonl  (override: ENGINE_REGISTRY_PATH env)
 * Append-only = tamper-evident, diffable, portable to the Nepse_Stonk
 * repo 1:1. Loading folds events into records; the file is never
 * rewritten. No Prisma, no migrations, works under tsx and Express.
 *
 * Server-only (node:fs / node:path / node:crypto).
 * ZERO LLM, zero randomness — deterministic, auditable, forever.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';

/* ------------------------------------------------------------------ */
/* Types                                                                */
/* ------------------------------------------------------------------ */

export type TrialStatus = 'registered' | 'shadow' | 'champion' | 'retired' | 'killed';

/** The purged walk-forward split a trial MUST be evaluated on. */
export interface SplitSpec {
  trainStart: string; // YYYY-MM-DD inclusive
  trainEnd: string;   // YYYY-MM-DD inclusive
  testStart: string;  // YYYY-MM-DD inclusive
  testEnd: string;    // YYYY-MM-DD inclusive
  embargoDays: number; // purge gap between train end and test start
}

export interface RegisterInput {
  family: string;        // e.g. 'event-drift', 'flow-momentum'
  hypothesis: string;    // plain-language falsifiable statement
  paramsHash?: string;   // hash of the parameter vector
  split: SplitSpec;
  notes?: string;
}

export interface TrialMetrics {
  /** Sharpe on the OOS window, PER-OBSERVATION (non-annualized). */
  sr?: number;
  nObs?: number;
  hitRate?: number;
  trades?: number;
  maxDrawdown?: number;
  brier?: number;
  [k: string]: number | undefined;
}

export interface DsrInput {
  sr: number;       // observed Sharpe, per-observation (non-annualized)
  nObs: number;     // number of return observations
  skew: number;     // skewness of returns
  kurt: number;     // kurtosis of returns (3 = normal; NOT excess)
  nTrials: number;  // independent trials before this one (registry supplies)
}

export interface TrialRecord {
  trialId: string;
  family: string;
  hypothesis: string;
  hypothesisHash: string;
  paramsHash: string | null;
  split: SplitSpec;
  notes: string | null;
  registeredAt: string;
  status: TrialStatus;
  lastDecisionAt: string | null;
  metricsOOS: TrialMetrics | null;
  dsr: { input: DsrInput; value: number } | null;
  decisionNote: string | null;
}

export interface GraveyardHit {
  trialId: string;
  family: string;
  status: TrialStatus;
}

export interface RegistryStats {
  nTrials: number; // all registers ever — the DSR N
  byStatus: Record<string, number>;
  graveyardCount: number;
  championCount: number;
  families: string[];
  lastActivityAt: string | null;
  registryPath: string;
}

/* ------------------------------------------------------------------ */
/* Registry event log shapes (JSONL lines)                              */
/* ------------------------------------------------------------------ */

interface RegisterEvent {
  v: 1;
  t: 'register';
  at: string;
  trialId: string;
  family: string;
  hypothesis: string;
  hypothesisHash: string;
  paramsHash: string | null;
  split: SplitSpec;
  notes: string | null;
}

interface DecisionEvent {
  v: 1;
  t: 'decision';
  at: string;
  trialId: string;
  to: TrialStatus;
  note: string | null;
  metrics?: TrialMetrics;
  dsrInput?: DsrInput;
  dsrValue?: number;
}

type RegistryEvent = RegisterEvent | DecisionEvent;

const ALLOWED_TRANSITIONS: Record<TrialStatus, TrialStatus[]> = {
  registered: ['shadow', 'retired', 'killed'],
  shadow: ['champion', 'retired', 'killed'],
  champion: ['retired', 'killed'],
  retired: [],
  killed: [],
};

export function normalizeHypothesis(h: string): string {
  return String(h ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function hypothesisHashOf(family: string, hypothesis: string, paramsHash?: string): string {
  return createHash('sha1')
    .update(family)
    .update('\u0000')
    .update(normalizeHypothesis(hypothesis))
    .update('\u0000')
    .update(paramsHash ?? '')
    .digest('hex');
}

/* ------------------------------------------------------------------ */
/* Deflated Sharpe Ratio — Bailey & López de Prado (2014)               */
/* ------------------------------------------------------------------ */

/** Normal CDF via Abramowitz–Stegun 7.1.26 erf approximation (|err| ≤ 1.5e-7).
 *  NOTE: the erf series evaluates erf(x); Φ(z) = 0.5·(1 + erf(z/√2)). */
export function normCdf(z: number): number {
  const x = z / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const poly =
    0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)));
  const y = 1 - t * poly * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

/** Inverse normal CDF — Acklam's rational approximation (|err| ≲ 1.15e-9). */
export function inverseNormCdf(p: number): number {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751862769e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368148039e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549729588048684, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134371263631, 3.754408661907416];
  const pLow = 0.02425;

  let q: number, r: number;
  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= 1 - pLow) {
    q = p - 0.5;
    r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
    ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

const EULER_GAMMA = 0.5772156649015329;
const E = Math.E;

/** Std error of a Sharpe estimate under non-normal returns.
 *  σ(SR̂) = sqrt( (1 − γ3·SR + (γ4−1)/4 · SR²) / (n−1) ). */
export function sharpeStd(sr: number, nObs: number, skew: number, kurt: number): number {
  if (nObs <= 1) return NaN;
  const inner = 1 - skew * sr + ((kurt - 1) / 4) * sr * sr;
  return Math.sqrt(Math.max(inner, 1e-12) / (nObs - 1));
}

/** Expected maximum SR of N independent null trials,
 *  E[max] ≈ σ(SR̂) · ((1−γ)·Z₁₋₁/ₙ + γ·Z₁₋₁/(N·e)). */
export function expectedMaxSharpe(sr: number, nObs: number, skew: number, kurt: number, nTrials: number): number {
  const sigma = sharpeStd(sr, nObs, skew, kurt);
  if (!Number.isFinite(sigma)) return NaN;
  if (nTrials <= 1) return 0;
  const z1 = inverseNormCdf(1 - 1 / nTrials);
  const z2 = inverseNormCdf(1 - 1 / (nTrials * E));
  return sigma * ((1 - EULER_GAMMA) * z1 + EULER_GAMMA * z2);
}

/** PSR: Prob[SR > benchmark] under non-normal returns. */
export function probabilisticSharpeRatio(
  sr: number,
  nObs: number,
  skew: number,
  kurt: number,
  benchmarkSr = 0
): number {
  const sigma = sharpeStd(sr, nObs, skew, kurt);
  if (!Number.isFinite(sigma) || sigma <= 0) return NaN;
  return normCdf((sr - benchmarkSr) / sigma);
}

/** DSR: PSR evaluated at benchmark = E[max SR over N prior trials].
 *  Inputs are per-observation (non-annualized) — annualize for display only. */
export function deflatedSharpeRatio(input: DsrInput): number {
  const { sr, nObs, skew, kurt, nTrials } = input;
  const sigma = sharpeStd(sr, nObs, skew, kurt);
  if (!Number.isFinite(sigma) || sigma <= 0) return NaN;
  const eMax = expectedMaxSharpe(sr, nObs, skew, kurt, nTrials);
  if (!Number.isFinite(eMax)) return NaN;
  return normCdf((sr - eMax) / sigma);
}

/** Annualization for DISPLAY only. Validation math runs per-observation. */
export function annualizeSharpe(sr: number, observationsPerYear: number): number {
  return sr * Math.sqrt(observationsPerYear);
}

/* ------------------------------------------------------------------ */
/* TrialRegistry                                                        */
/* ------------------------------------------------------------------ */

export interface RegisterOutcome {
  blocked: boolean;
  trialId: string | null;
  reason: string;
  prior?: GraveyardHit;
}

export interface DecideOutcome {
  ok: boolean;
  reason: string;
}

export class TrialRegistry {
  private readonly filePath: string;
  private records: Map<string, TrialRecord> = new Map();
  private loaded = false;

  constructor(filePath?: string) {
    this.filePath =
      filePath ??
      process.env.ENGINE_REGISTRY_PATH ??
      path.join(process.cwd(), 'db', 'engine', 'trials.jsonl');
  }

  get path(): string {
    return this.filePath;
  }

  /** Fold the append-only event log into records. Tolerates a fresh start. */
  load(): TrialRecord[] {
    this.records = new Map();
    this.loaded = true;
    if (!fs.existsSync(this.filePath)) return [];
    const lines = fs.readFileSync(this.filePath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      let ev: RegistryEvent;
      try {
        ev = JSON.parse(trimmed) as RegistryEvent;
      } catch {
        continue; // corrupted line: registry is append-only; skip rather than die
      }
      this.fold(ev);
    }
    return this.list();
  }

  private fold(ev: RegistryEvent): void {
    if (ev.t === 'register') {
      if (this.records.has(ev.trialId)) return; // idempotent replay
      this.records.set(ev.trialId, {
        trialId: ev.trialId,
        family: ev.family,
        hypothesis: ev.hypothesis,
        hypothesisHash: ev.hypothesisHash,
        paramsHash: ev.paramsHash,
        split: ev.split,
        notes: ev.notes,
        registeredAt: ev.at,
        status: 'registered',
        lastDecisionAt: null,
        metricsOOS: null,
        dsr: null,
        decisionNote: null,
      });
    } else {
      const rec = this.records.get(ev.trialId);
      if (!rec) return;
      rec.status = ev.to;
      rec.lastDecisionAt = ev.at;
      rec.decisionNote = ev.note;
      if (ev.metrics) rec.metricsOOS = ev.metrics;
      if (ev.dsrInput && ev.dsrValue !== undefined) {
        rec.dsr = { input: ev.dsrInput, value: ev.dsrValue };
      }
    }
  }

  private ensureLoaded(): void {
    if (!this.loaded) this.load();
  }

  private append(ev: RegistryEvent): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(this.filePath, JSON.stringify(ev) + '\n', 'utf8');
  }

  private nextTrialId(): string {
    this.ensureLoaded();
    let n = 0;
    for (const key of this.records.keys()) n += 1;
    return 'T-' + String(n + 1).padStart(4, '0');
  }

  /**
   * Register a trial. BLOCKED if the same (family, hypothesis, params)
   * hash was already killed or retired — dead hypotheses stay dead.
   * Re-registration of an ACTIVE hypothesis is also refused: mutate
   * the running trial via decide() instead.
   */
  register(input: RegisterInput): RegisterOutcome {
    this.ensureLoaded();
    if (!input.family?.trim()) return { blocked: true, trialId: null, reason: 'missing family' };
    if (!input.hypothesis?.trim()) return { blocked: true, trialId: null, reason: 'missing hypothesis' };

    const hash = hypothesisHashOf(input.family, input.hypothesis, input.paramsHash);
    for (const rec of this.records.values()) {
      if (rec.hypothesisHash === hash) {
        const prior: GraveyardHit = { trialId: rec.trialId, family: rec.family, status: rec.status };
        if (rec.status === 'killed' || rec.status === 'retired') {
          return { blocked: true, trialId: null, reason: `graveyard: ${rec.trialId} ${rec.status}`, prior };
        }
        return { blocked: true, trialId: null, reason: `already active: ${rec.trialId} ${rec.status}`, prior };
      }
    }

    const trialId = this.nextTrialId();
    const ev: RegisterEvent = {
      v: 1,
      t: 'register',
      at: new Date().toISOString(),
      trialId,
      family: input.family.trim(),
      hypothesis: input.hypothesis.trim(),
      hypothesisHash: hash,
      paramsHash: input.paramsHash ?? null,
      split: input.split,
      notes: input.notes?.trim() ?? null,
    };
    this.append(ev);
    this.fold(ev);
    return { blocked: false, trialId, reason: 'registered' };
  }

  /** Record a lifecycle decision with optional OOS metrics + DSR. */
  decide(
    trialId: string,
    to: TrialStatus,
    note?: string,
    metrics?: TrialMetrics,
    dsrInput?: DsrInput
  ): DecideOutcome {
    this.ensureLoaded();
    const rec = this.records.get(trialId);
    if (!rec) return { ok: false, reason: `unknown trial: ${trialId}` };
    const allowed = ALLOWED_TRANSITIONS[rec.status];
    if (!allowed.includes(to)) {
      return { ok: false, reason: `illegal transition ${rec.status} → ${to}` };
    }
    let dsrValue: number | undefined;
    if (dsrInput) dsrValue = deflatedSharpeRatio(dsrInput);
    const ev: DecisionEvent = {
      v: 1,
      t: 'decision',
      at: new Date().toISOString(),
      trialId,
      to,
      note: note?.trim() ?? null,
      metrics,
      dsrInput,
      dsrValue,
    };
    this.append(ev);
    this.fold(ev);
    return { ok: true, reason: `${trialId} → ${to}` };
  }

  list(): TrialRecord[] {
    this.ensureLoaded();
    const out = Array.from(this.records.values());
    out.sort((a, b) => (a.registeredAt < b.registeredAt ? -1 : 1));
    return out;
  }

  get(trialId: string): TrialRecord | null {
    this.ensureLoaded();
    return this.records.get(trialId) ?? null;
  }

  /** Killed/retired hypotheses — the memory that stops re-mining. */
  graveyard(): TrialRecord[] {
    this.ensureLoaded();
    return this.list().filter((r) => r.status === 'killed' || r.status === 'retired');
  }

  /** Total number of trials ever registered = the N for DSR. */
  nTrials(): number {
    this.ensureLoaded();
    return this.records.size;
  }

  stats(): RegistryStats {
    this.ensureLoaded();
    const byStatus: Record<string, number> = {};
    const families: Record<string, boolean> = {};
    let lastActivityAt: string | null = null;
    for (const rec of this.records.values()) {
      byStatus[rec.status] = (byStatus[rec.status] ?? 0) + 1;
      families[rec.family] = true;
      if (rec.lastDecisionAt && (!lastActivityAt || rec.lastDecisionAt > lastActivityAt)) {
        lastActivityAt = rec.lastDecisionAt;
      }
      if (!lastActivityAt || rec.registeredAt > lastActivityAt) lastActivityAt = rec.registeredAt;
    }
    return {
      nTrials: this.records.size,
      byStatus,
      graveyardCount: (byStatus['killed'] ?? 0) + (byStatus['retired'] ?? 0),
      championCount: byStatus['champion'] ?? 0,
      families: Object.keys(families).sort(),
      lastActivityAt,
      registryPath: this.filePath,
    };
  }
}

/** Default-process registry (env override: ENGINE_REGISTRY_PATH). */
export function defaultTrialRegistry(): TrialRegistry {
  return new TrialRegistry();
}
