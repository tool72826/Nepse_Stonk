/**
 * RL CORE — TABULAR Q-LEARNING AGENT
 * ------------------------------------------------------------------
 * Deliberately small, deterministic, and auditable:
 *   - Q table: Map<stateKey, Float64Array(numActions)>, zero-initialized
 *   - Policy: epsilon-greedy with argmax tie-break on LOWEST action id
 *     (deterministic; identical inputs -> identical policy, forever)
 *   - Exploration: xorshift32 PRNG seeded from config (Math.random is
 *     banned here — the Phase 0 determinism discipline applies)
 *   - Update: Q(s,a) += alpha * (r + gamma * max_a' Q(s',a') - Q(s,a))
 *
 * One epoch = one full pass (episode) over the train window with the
 * env reset; alpha and epsilon decay linearly toward their floors.
 */

export class DeterministicRng {
  private state: number;

  constructor(seed: number) {
    // xorshift32 cannot start at 0; displace constant for degenerate seeds.
    this.state = seed >>> 0;
    if (this.state === 0) this.state = 0x9e3779b9;
  }

  nextUint32(): number {
    let x = this.state;
    x ^= (x << 13) >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    this.state = x >>> 0;
    return this.state;
  }

  nextFloat(): number {
    return this.nextUint32() / 4294967296;
  }

  nextInt(boundExclusive: number): number {
    if (boundExclusive <= 1) return 0;
    return this.nextUint32() % boundExclusive;
  }
}

export interface QAgentStats {
  statesVisited: number;
  qCellsPopulated: number;
  qCellCount: number;
}

export class TabularQLearningAgent {
  public readonly numActions: number;
  private readonly q = new Map<string, Float64Array>();
  private readonly rng: DeterministicRng;

  constructor(numActions: number, seed: number) {
    this.numActions = numActions;
    this.rng = new DeterministicRng(seed);
  }

  private row(stateKey: string): Float64Array {
    let row = this.q.get(stateKey);
    if (!row) {
      row = new Float64Array(this.numActions);
      this.q.set(stateKey, row);
    }
    return row;
  }

  /** epsilon-greedy action; unvisited states explore by rng. */
  act(stateKey: string, epsilon: number): number {
    if (this.rng.nextFloat() < epsilon) {
      return this.rng.nextInt(this.numActions);
    }
    return this.greedyAction(stateKey);
  }

  /** Deterministic argmax with lowest-index tie-break. */
  greedyAction(stateKey: string): number {
    const row = this.q.get(stateKey);
    if (!row) return 0;
    let best = 0;
    let bestVal = row[0];
    for (let a = 1; a < this.numActions; a++) {
      if (row[a] > bestVal) {
        bestVal = row[a];
        best = a;
      }
    }
    return best;
  }

  /** One TD(0) update; returns the absolute TD error for diagnostics. */
  update(
    stateKey: string,
    action: number,
    reward: number,
    nextStateKey: string | null,
    done: boolean,
    alpha: number,
    gamma: number
  ): number {
    const row = this.row(stateKey);
    const nextRow = nextStateKey !== null && !done ? this.q.get(nextStateKey) : null;
    let nextMax = 0;
    if (nextRow) {
      nextMax = nextRow[0];
      for (let a = 1; a < this.numActions; a++) {
        if (nextRow[a] > nextMax) nextMax = nextRow[a];
      }
    }
    const target = done ? reward : reward + gamma * nextMax;
    const tdError = target - row[action];
    row[action] += alpha * tdError;
    return Math.abs(tdError);
  }

  stats(): QAgentStats {
    let qCells = 0;
    for (const row of this.q.values()) {
      for (let a = 0; a < row.length; a++) {
        if (row[a] !== 0) qCells++;
      }
    }
    return {
      statesVisited: this.q.size,
      qCellsPopulated: qCells,
      qCellCount: this.q.size * this.numActions
    };
  }

  /** JSON-safe Q table snapshot (artifact persistence). */
  serializeQTable(): Record<string, number[]> {
    const out: Record<string, number[]> = {};
    for (const [stateKey, row] of this.q) {
      out[stateKey] = Array.from(row, (v) => Math.round(v * 1e9) / 1e9);
    }
    return out;
  }

  loadQTable(table: Record<string, number[]>): void {
    this.q.clear();
    for (const [stateKey, values] of Object.entries(table)) {
      const row = new Float64Array(this.numActions);
      for (let a = 0; a < Math.min(this.numActions, values.length); a++) {
        row[a] = Number.isFinite(values[a]) ? values[a] : 0;
      }
      this.q.set(stateKey, row);
    }
  }
}
