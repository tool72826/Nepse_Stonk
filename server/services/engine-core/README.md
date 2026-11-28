# engine-core — Phase 0 (institutional layer)

The self-learning engine's honesty layer. Nothing here predicts anything;
everything here makes sure what predicts later cannot lie to itself.

**Zero LLM by construction. Zero external dependencies.** Every file is
framework-free TypeScript and ports 1:1 into Nepse_Stonk's Express server
(`server/services/engine-core/`).

## Files

| File | What it is |
|---|---|
| `contracts.ts` | Typed schemas + runtime validators for every dataset (DailyBar, FloorsheetTrade, CorporateEvent, MacroPoint, SecurityMeta, SourceHealth). Bad rows are quarantined with reasons, never dropped silently. Encodes domain rules Prisma can't: OHLC consistency, Saturday closure, floorsheet amount arithmetic, symbol grammar. |
| `ontology.ts` | The canonical NEPSE event dictionary — 26 event types across 6 categories, each with deterministic aliases (EN + conservative Nepali), a temporal model, and a drift hypothesis the backtest must confirm or kill. `resolveEventType()` is the deterministic resolver (no LLM, no randomness). |
| `trial-registry.ts` | Append-only JSONL registry of every experiment: register → shadow → champion/kill. Graveyard blocks re-registration of dead hypotheses (cure for data-mining amnesia). `deflatedSharpeRatio()` implements Bailey & López de Prado (2014) — the correction for multiple testing that needs the registry's N. |

Storage: `db/engine/trials.jsonl` (override with `ENGINE_REGISTRY_PATH` env).
Append-only: the file is never rewritten; loading folds the event log.

## The trial protocol

1. **Register before running.** A trial that does not exist in the registry
   before its evaluation does not get to report results. The register call
   requires the exact purged split (train/test windows + embargo days).
2. **One hypothesis, one hash.** (family, hypothesis, paramsHash) is hashed;
   identical hashes are refused — dead ones by the graveyard, live ones as
   duplicates. If you change the hypothesis, register a new trial with a
   note linking the lineage.
3. **Decision is an event, not an edit.** `decide(trialId, status, note,
   metrics, dsrInput)` appends to the log. Legal transitions only:
   registered → shadow → champion | retired, and anything active → killed.
4. **DSR at the moment of decision.** When a challenger's OOS Sharpe is
   recorded, the registry supplies N = trials run so far, and the DSR is
   computed with the OOS window's own skew/kurtosis. A Sharpe that does not
   survive N trials is not an edge — it is the best of noise.

## Kill criteria (from the build plan — enforced socially, by you)

| Gate | Fail condition → action |
|---|---|
| Phase 1 | floorsheet history < 2 years, or parse coverage < 95% → stop, re-scope data |
| Phase 2 | no signal family with DSR > 0 after correction → data problem, do not stack models |
| Phase 3 | ensemble < best single family + 25% risk-adjusted → drop the ensemble, keep the family |
| Phase 4 | regime layer doesn't cut tail drawdown → keep vol-targeting only |
| Phase 5 | valuation lab never promotes > 2 sources → manual data discovery |

## Location

These files now live at `server/services/engine-core/` — no
imports to fix (no `@/` aliases inside the folder). The registry path env
and `db/engine/` convention carry over unchanged.
