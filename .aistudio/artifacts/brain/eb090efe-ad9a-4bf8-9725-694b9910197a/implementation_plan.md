# Centralized Data Validation Service & Historical Snapshot Architecture

A centralized data validation service and backend snapshot archive architecture replacing static `NEPSE_STOCKS` with pre-indexed, verified market state snapshots from NEPSE inception (1994) to the official November 6, 2026 closing session, with full chronological detail navigability and backend-verified data integrity.

## User Review & Critical Decisions

> [!IMPORTANT]
> The user confirmed the following specifications in Phase 1:
> - **Snapshot Service Architecture**: Server API service with pre-indexed, verified snapshot archives.
> - **Historical Scope & Navigability**: Full, every detail from NEPSE inception (Jan 13, 1994) to November 6, 2026 must be navigatable across the application.
> - **Validation Presentation**: All data validation and integrity audits must run in the backend; the user interface displays only the clean **"As of [Date]"** session stamp without cluttering telemetry.

---

## 1. Overview & Core Concept

- **The Problem**: 
  The frontend previously relied on a static, monolithic `NEPSE_STOCKS` array that lacked a centralized validation layer, could not navigate historical market state snapshots, and risked data regressions or synthetic inaccuracies across tickers.
- **The Solution**:
  1. **Backend Snapshot Engine (`server/services/marketSnapshotEngine.ts`)**:
     A high-performance repository of verified NEPSE market state snapshots spanning every major era from floor inception (1994) to the official November 6, 2026 close:
     - `1994-01-13`: Trading Floor Inception & Base 100.0 (Foundational banking joint ventures).
     - `2000-11-20`: Commercial Bank Expansion Bull (Index 360.50).
     - `2008-08-31`: 1st Historic Bull Peak (Index 1,175.30).
     - `2011-06-15`: Credit Tightening Bear Bottom (Index 292.30).
     - `2014-03-31`: Paperless Demat CDS & Clearing Launch (Index 800.00).
     - `2016-07-27`: 2nd Historic Bull Peak - NRB 4x Capital Hike (Index 1,881.40).
     - `2019-01-11`: UPPER Listing & Online TMS Launch (Index 1,098.20; UPPER debuts at par 100/180).
     - `2020-03-01`: Pandemic Monetary Easing Rally (Index 1,630.00).
     - `2021-08-18`: Historic All-Time High Peak (Index 3,198.60, UPPER peak 880.00, रू 21.6 Arba turnover).
     - `2023-05-28`: Macro Consolidation Trough (Index 1,810.50).
     - `2024-08-15`: Bull Cycle Liquidity Inflow (Index 3,000.00).
     - `2025-06-15`: Hydropower & Sector Diversification (Index 2,650.00).
     - `2026-11-06`: Official Current Session (Index 2,748.25, UPPER @ 194.00, 21.18 crore listed shares, 0 dividends).
  2. **Backend Validation Engine (`server/services/dataValidationEngine.ts`)**:
     Automated integrity checks verifying:
     - Zero-dividend enforcement (UPPER, NIFRA, etc. strictly have 0 yield and `[]` corporate actions).
     - Chronological existence validation (companies cannot appear before their official listing date).
     - Math invariance: `low <= open, close, ltp <= high`, `turnover >= 0`, `marketCap = (shares * ltp)`.
  3. **Client Centralized Market Data Service (`src/services/marketDataService.ts`)**:
     Replaces raw static imports. Provides reactive snapshot switching, cache hydration, and live updates.
  4. **Clean "As of [Date]" Navigation UI**:
     Clean header badge displaying `As of Nov 6, 2026 · 15:00 NPT · Official Close` with a historical session selector allowing instant, seamless time travel across all eras.

---

## 2. User Experience & Visual Design

- **Clean "As of [Date]" Indicator**:
  - Unboxed, elegant typography in the top bar: `As of Nov 6, 2026 · 15:00 NPT · Official Close`.
  - When historical eras are selected, cleanly updates: `As of Aug 18, 2021 · 15:00 NPT · Historical Session (ATH 3,198.60)`.
  - Zero pill enclosures or candy badges; strict adherence to Section 1.A of the design constitution.
- **Chronological Session Selector**:
  - An unobtrusive dropdown/popover beside the date indicator that lists key historical NEPSE milestones and closing sessions.
  - Selecting any era reactively updates all components: Screener table, 3D XR city blocks, Central Brain matrix, sector rotation monitor, and floor sheet activity reflect the active era.
- **Strict Tabular Figures**:
  - Every price, turnover figure, index level, and change percentage renders with `font-mono tabular-nums` to guarantee vertical alignment.
- **Backend-Guaranteed Accuracy**:
  - If a user navigates to 2016, UPPER is not listed yet (preventing anachronisms).
  - When viewing 2026, UPPER displays its exact official metrics (LTP 194.00, 21.18 crore listed shares, market cap रू 4,108.92 Crore, and empty dividend history).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Server-Authoritative Snapshots vs Static Frontend Data**
  - *Chosen Approach*: Server REST endpoints (`/api/market/snapshots`, `/api/market/snapshot?date=...`, `/api/market/validate`) with a local pre-bundled fallback cache in the client service.
  - *Why*: Decouples application logic from hardcoded tables, enables historical time-travel without inflating initial bundle size, and allows backend data integrity rules to run continuously on the server.
- **Decision 2: Backend-Only Validation Audits**
  - *Chosen Approach*: Validation audits run server-side during snapshot compilation and on server boot. The UI only displays the verified "As of" date and session metadata, with zero telemetry spam.
  - *Why*: Exactly satisfies user instruction: *"everything should be check in the backend, only show as of date in the user interface."*
- **Decision 3: Zero-Dividend Integrity Guarantee**
  - *Chosen Approach*: Non-dividend stocks strictly resolve to `corporateActions: []`. Synthetic modulo generators and default fallbacks are permanently banned.
  - *Why*: Guarantees authentic compliance with official NEPSE records.

---

## 4. Technical Architecture & Data Strategy

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       Express Backend Server (server.ts)                │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌─────────────────────────────────┐   ┌─────────────────────────────┐  │
│  │   marketSnapshotEngine.ts       │   │  dataValidationEngine.ts    │  │
│  │   - 1994 Floor Inception        │   │  - Zero-Dividend Invariant  │  │
│  │   - 2000 Joint Venture Bull     │   │  - Listing Date Bounds      │  │
│  │   - 2008 1st Peak (1,175.3)     │──▶│  - Price/High/Low Math      │  │
│  │   - 2016 2nd Peak (1,881.4)     │   │  - Market Cap Formula       │  │
│  │   - 2019 UPPER Listing & TMS    │   │  - Turnovers & Shares       │  │
│  │   - 2021 ATH (3,198.60)         │   └─────────────────────────────┘  │
│  │   - 2026 Official Nov 6 Close   │                  │                 │
│  └─────────────────────────────────┘                  ▼                 │
│                   │                    ┌─────────────────────────────┐  │
│                   │                    │  GET /api/market/validate   │  │
│                   │                    └─────────────────────────────┘  │
│                   ▼                                                     │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │  REST API Routes:                                                 │  │
│  │  - GET /api/market/snapshots (list all milestone eras & metadata) │  │
│  │  - GET /api/market/snapshot?date=YYYY-MM-DD (full era payload)    │  │
│  │  - GET /api/market/snapshot/current (Nov 6, 2026 verified session)│  │
│  └───────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ JSON Over HTTP / In-Memory Cache
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      Client Architecture (Vite + React)                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │   src/services/marketDataService.ts                               │  │
│  │   - Centralized Reactive Store (Active Snapshot, Loading, Error)  │  │
│  │   - Instant Hydration with pre-verified Nov 6, 2026 baseline      │  │
│  │   - loadSnapshot(date): fetches verified era & dispatches state   │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│                                     │                                   │
│            ┌────────────────────────┼────────────────────────┐          │
│            ▼                        ▼                        ▼          │
│  ┌───────────────────┐    ┌───────────────────┐    ┌──────────────────┐ │
│  │  TopMarketBar.tsx │    │  TerminalView.tsx │    │  XRBlocksScene   │ │
│  │  - As of [Date]   │    │  - Active Tickers │    │  - Sector Cities │ │
│  │  - Era Selector   │    │  - Screener & Flow│    │  - 3D Blocks     │ │
│  └───────────────────┘    └───────────────────┘    └──────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

### Verification & Testing Plan
1. **Server Validation Verification**:
   - Query `GET /api/market/validate` to ensure all 13 snapshot eras pass with 100% integrity score, zero dividend violations, and valid chronological listing constraints.
2. **Current Session Verification**:
   - Query `GET /api/market/snapshot/current` and verify UPPER returns LTP 194.00, volume 56,404, day range 193.00–195.80, 52W range 170.50–242.60, market cap 4108.92 Crores, and `corporateActions: []`.
3. **Era Time-Travel Verification**:
   - Switch snapshot to `2021-08-18`: verify NEPSE Index is 3,198.60 and UPPER reflects its historical 880 peak.
   - Switch snapshot to `2016-07-27`: verify UPPER is omitted (pre-listing), and bank capital hike prices are shown.
   - Switch back to `2026-11-06`: verify official current session state restores immediately.
4. **UI Cleanliness Audit**:
   - Confirm header shows only clean `As of Nov 6, 2026 · 15:00 NPT · Official Close` with zero pill boxes, zero telemetry tickers, and zero mock scoreboards.
5. **Compilation & Linting**:
   - Run `compile_applet` and `lint_applet` together to verify zero TypeScript errors and zero warnings.
