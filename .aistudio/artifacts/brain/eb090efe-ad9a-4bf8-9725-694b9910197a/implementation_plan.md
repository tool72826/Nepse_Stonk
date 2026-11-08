# Strategic Roadmap: Top 5 Institutional Features for TICKR

A comprehensive research report and strategic implementation plan designed specifically for **Institutional Portfolio Managers and Equity Analysts** operating in the Nepal Stock Exchange (NEPSE). This roadmap synthesizes all four core market domains—**Smart Money Flow, Macro Stress-Testing, Regulatory Surveillance, and Algorithmic Order Staging**—into an institutional-grade platform architecture.

---

## Executive Summary & Research Findings

NEPSE is historically characterized by structural liquidity bottlenecks, retail herd behavior, and opaque broker floor-sheet dynamics. Institutional funds, mutual funds, merchant banks, and life/non-life insurance treasuries face distinct operational challenges:
1. **Floor Sheet Opacity**: Broker syndicate concentration (e.g., top desks like Broker 58, 45, 34, 49) often moves 35–50% of daily sector turnover before it reflects in retail technical indicators.
2. **Idiosyncratic Nepal Macro Risks**: Nepal Rastra Bank (NRB) monetary directives (e.g., policy rate shifts, margin lending ceilings, CD ratio limits) and seasonal hydrology cycles (dry-season run-of-river generation drop of 40–60%) drastically impact equities in ways generic global financial software cannot model.
3. **Regulatory Surveillance Gaps**: Minimum Capital Adequacy Ratios (CAR), Non-Performing Loan (NPL) provisioning escalation, and 3-year promoter lock-in expiration dates require proactive monitoring to avoid sudden equity dilution.
4. **Execution Slippage**: Submitting block orders (>10,000 shares) in shallow order books causes massive adverse price shocks without algorithmic slicing (TWAP/VWAP/Iceberg).

To address these core challenges, we have researched, designed, and prioritized the **5 Best Features** for TICKR, mapped into phased release milestones.

---

## The 5 Best Features: Deep Research & Architecture

### Feature 1: Institutional Smart Money Flow & Broker Floor-Sheet Intelligence (The Syndicate Radar)
- **Domain**: Institutional Alpha & Microstructure Intelligence
- **Core Capabilities**:
  - **Top Broker Accumulation/Distribution Matrix**: Real-time and end-of-day parsing of floor-sheet transactions categorizing trading by key institutional houses (Broker 58 - Naasa, Broker 45 - Imperial, Broker 34 - Vision, Broker 49 - Online, Broker 57 - Arya, etc.).
  - **Net Smart Money Ratio (SMR)**: Calculated as `(Top 5 Broker Net Buying Volume - Top 5 Broker Net Selling Volume) / Total Traded Volume`. Flags stealth accumulation before price breakouts.
  - **Institutional Block Trade Scanner**: Automatically flags transactions exceeding 5,000 shares or रू 25 Lakhs in value, tracking execution price vs. current VWAP.
  - **Cross-Ticker Syndicate Clustering**: Visualizes when top broker desks simultaneously accumulate correlated pairs (e.g., banking sector rotation or hydro bundle accumulation).
- **Institutional Value**: Enables fund managers to detect institutional accumulation and avoid selling into smart-money absorptions.

---

### Feature 2: Multi-Asset Portfolio Risk Engine & Nepal Macro Stress-Tester
- **Domain**: Portfolio Risk Simulation & Stress Testing
- **Core Capabilities**:
  - **Parametric & Historical VaR / CVaR (Expected Shortfall)**: Computes 95% and 99% 1-day and 10-day Value-at-Risk across equity holdings using 3-year verified covariance matrices.
  - **NRB Monetary Policy Stress-Tester**:
    - Scenario A: *Interest Rate Hike (+150 bps)*: Simulates credit margin squeeze on commercial banks (NABIL, GBIME, NICA) and higher financing costs on leveraged hydropowers.
    - Scenario B: *Single Borrower Cap / CD Ratio Tightening*: Simulates market liquidity contraction and collateral liquidation risk across margin portfolios.
  - **Hydrology & Seasonal Energy Shock Model**:
    - Simulates dry-season (Mangsir to Baisakh) generation reduction (40–60% output drop) on Run-of-River (RoR) hydropowers like UPPER, CHCL, and SHPC vs. Peaking RoR/Storage assets. Calculates projected quarterly PPA revenue shocks.
  - **Factor Decomposition**: Beta, Treynor, Sharpe, Sortino, Maximum Drawdown, and Sector Concentration limits.
- **Institutional Value**: Gives investment committees mathematical evidence of downside vulnerability under Nepal-specific monetary and climatic shocks.

---

### Feature 3: Automated Regulatory Compliance & Promoter Lock-In Surveillance Radar
- **Domain**: Governance & Corporate Action Scanner
- **Core Capabilities**:
  - **NRB Banking Prudential Monitor**:
    - Live tracking of Capital Adequacy Ratio (CAR vs. 11% regulatory minimum), Tier-1 Capital, and Statutory Liquidity Ratio (SLR).
    - NPL escalation alerts: Flags banks approaching the 5% regulatory redline with automated loan-loss provisioning sensitivity checks.
  - **3-Year Promoter Lock-In Expiration Radar**:
    - Comprehensive calendar tracking the exact expiry of 3-year statutory lock-in periods for hydro, microfinance, and insurance promoter shares.
    - Dilution flood risk score estimating potential supply shock when promoter shares convert to tradeable public float.
  - **Corporate Action Dilution & Rights (Haqprad) Modeling**:
    - Exact theoretical ex-dividend and ex-rights price adjustments with book-closure countdowns and cash payout schedules.
- **Institutional Value**: Eliminates compliance blind spots and protects institutional balance sheets against surprise secondary offerings and regulatory sanctions.

---

### Feature 4: Algorithmic Order Staging Sandbox & Execution Cost Estimator
- **Domain**: Paper Trading Sandbox & Execution Simulation
- **Core Capabilities**:
  - **NEPSE TMS Execution Simulator**:
    - Simulates NEPSE order book matching with realistic market depth, bid-ask spreads, and order queues.
  - **Algorithmic Order Slicing Engines**:
    - **TWAP (Time-Weighted Average Price)**: Slices block orders evenly across 15-minute trading intervals from 11:00 AM to 3:00 PM NPT.
    - **VWAP (Volume-Weighted Average Price)**: Dynamically weights slice sizes based on historical NEPSE intraday volume curves (peak volume at open 11:00–11:30 and close 2:30–3:00).
    - **Iceberg Orders**: Masks large orders (e.g., 25,000 shares) by displaying only 500-share visible lots on market depth.
  - **Market Impact & Slippage Predictor**:
    - Estimates cost of execution: calculates expected basis-point slippage if an institutional order consumes multiple depth levels.
  - **Custodial Ledger Reconciliation**:
    - Tracks portfolio cash balances, pledge collateral, and brokerage commissions (0.27%–0.40% SEBON tiered fees + DP fee + SEBON regulatory levy).
- **Institutional Value**: Allows execution traders to stress-test execution strategies without market impact or capital risk.

---

### Feature 5: Spatial Factor Risk 3D Hologram & Relational Syndicate Topology
- **Domain**: Visual Analytics & 3D Spatial Intelligence
- **Core Capabilities**:
  - **3D Factor Space in XR Blocks**:
    - Upgrades the WebGL trading floor into a multi-axis institutional factor space:
      - X-Axis: Market Capitalization & Free-Float Liquidity.
      - Y-Axis: 30-Day Historical Volatility / Risk-Weight.
      - Z-Axis: Institutional Smart Money Accumulation Flow.
  - **Relational Syndicate & Debt Topology**:
    - Renders interactive 3D edges between corporate blocks showing consortium loan syndication exposures, shared Board of Directors (BOD interlocks), and corporate cross-holdings.
  - **Liquidity Black Hole Detection**:
    - Dynamically pulses in warning amber/red any stock where the fund's held position would require > 10 full trading days to liquidate under current 30D median volume.
  - **Interactive Factor Slicing Plane**:
    - Allows analysts to slide 2D clipping planes through the 3D space to isolate undervalued, low-debt, high-liquidity stocks instantly.
- **Institutional Value**: Translates massive multidimensional datasets into intuitive, board-ready spatial intelligence.

---

## Technical Architecture & Integration Matrix

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                    TICKR INSTITUTIONAL ARCHITECTURE                           │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                    Backend Server Services (server/services/)          │  │
│  │                                                                        │  │
│  │  ┌────────────────────────┐  ┌───────────────────────┐                 │  │
│  │  │ floorSheetService.ts   │  │ portfolioRiskModel.ts │                 │  │
│  │  │ - Top Broker Net Flow  │  │ - Historical & Par VaR│                 │  │
│  │  │ - Syndicate Detector   │  │ - Hydrology Shocks    │                 │  │
│  │  │ - Block Trade Scanner  │  │ - NRB Rate Hike Engine│                 │  │
│  │  └───────────┬────────────┘  └───────────┬───────────┘                 │  │
│  │              │                           │                             │  │
│  │  ┌───────────┴────────────┐  ┌───────────┴───────────┐                 │  │
│  │  │ regulatoryRadar.ts     │  │ executionEngine.ts    │                 │  │
│  │  │ - CAR/NPL Surveillance │  │ - TWAP/VWAP Slicing   │                 │  │
│  │  │ - Lock-in Expirations  │  │ - Depth Slippage Calc │                 │  │
│  │  │ - Dilution Calculator  │  │ - TMS Order Sandbox   │                 │  │
│  │  └────────────────────────┘  └───────────────────────┘                 │  │
│  └─────────────────────────────────────┬──────────────────────────────────┘  │
│                                        │ REST APIs & Streaming Events        │
│                                        ▼                                     │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                    Frontend Institutional Workspace                    │  │
│  │                                                                        │  │
│  │  ┌───────────────────────────┐      ┌───────────────────────────────┐  │  │
│  │  │ InstitutionalAnalyticsBar │      │ PortfolioStressSimulator      │  │  │
│  │  │ - SMR Flow Gauges         │      │ - NRB Shock Scenarios         │  │  │
│  │  │ - Active Era & Reg Status │      │ - Hydrology Energy Drop       │  │  │
│  │  └───────────────────────────┘      └───────────────────────────────┘  │  │
│  │  ┌───────────────────────────┐      ┌───────────────────────────────┐  │  │
│  │  │ BrokerSyndicateTable      │      │ ExecutionSandboxModal         │  │  │
│  │  │ - Broker 58/45/34 Net Pos │      │ - TWAP/VWAP Order Slicing     │  │  │
│  │  │ - Block Trade Feed        │      │ - Market Impact Estimator     │  │  │
│  │  └───────────────────────────┘      └───────────────────────────────┘  │  │
│  │  ┌───────────────────────────┐      ┌───────────────────────────────┐  │  │
│  │  │ RegulatorySurveillanceTab │      │ SpatialRiskFactorScene (3D)   │  │  │
│  │  │ - Lock-in Countdown       │      │ - Volatility/Flow/Cap 3D      │  │  │
│  │  │ - CAR/NPL Health Checks   │      │ - Liquidity Black Hole Alarms │  │  │
│  │  └───────────────────────────┘      └───────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## Phased Implementation Roadmap

### Milestone 1: Institutional Smart Money Flow & Broker Floor-Sheet Radar
- **Deliverables**:
  - `server/services/floorSheetService.ts`: Ingests and aggregates broker transaction logs; computes Top Broker Net Position, Smart Money Ratio (SMR), and identifies block trades (> 5,000 shares).
  - `src/components/institutional/BrokerFloorSheetRadar.tsx`: Interactive broker matrix showing Broker 58, 45, 34, 49, 57 net flows, accumulation bars, and cross-broker ticker clusters.
  - Integration with `StockDetailDrawer`: Displays institutional accumulation score alongside retail technical sparklines.

### Milestone 2: Multi-Asset Portfolio Risk Engine & Nepal Macro Stress-Testing
- **Deliverables**:
  - `server/services/portfolioRiskModel.ts`: Computes 95%/99% VaR, Conditional VaR (Expected Shortfall), beta sensitivities, and covariance matrices.
  - `src/components/institutional/MacroStressTestModal.tsx`:
    - Scenario toggle: NRB Policy Rate Shift (+150 bps) and Hydrology Dry-Season Run-of-River generation contraction.
    - Live portfolio P&L stress curves, worst-case drawdown projections, and capital cushion recommendations.

### Milestone 3: Automated Regulatory Compliance & Promoter Lock-In Surveillance
- **Deliverables**:
  - `server/services/regulatoryRadar.ts`: Pre-indexed database of bank CAR/NPL metrics, statutory lock-in expiry dates, and rights share offerings.
  - `src/components/institutional/RegulatoryRadarView.tsx`: Tabular surveillance radar with color-coded regulatory thresholds (CAR < 11%, NPL > 4.5%), countdown badges to lock-in expiry, and estimated float-increase percentages.

### Milestone 4: Algorithmic Order Staging Sandbox & Execution Cost Estimator
- **Deliverables**:
  - `server/services/executionSimulator.ts`: Realistic virtual TMS order book matching engine with depth consumption and slippage modeling.
  - `src/components/institutional/ExecutionSandboxModal.tsx`:
    - TWAP and VWAP order slicing configuration interface.
    - Iceberg order disguise controls and market impact preview before staging.
    - Custodial Demat ledger tracking cash reserves, transaction fees, and portfolio equity.

### Milestone 5: Spatial Factor Risk 3D Hologram & Unified Institutional Terminal
- **Deliverables**:
  - `src/components/xr/SpatialRiskFactorScene.tsx`: Three.js factor landscape mapping Volatility, Market Cap, and Smart Money Flow into 3D coordinates.
  - Liquidity Black Hole visual shaders highlighting illiquid positions.
  - Top-level institutional mode toggle seamlessly unifying all five features into the TICKR cockpit.

---

## Verification & Validation Plan

1. **Floor-Sheet Math & Accumulation Invariance**:
   - Verify `Sum(Broker Net Buys) == Sum(Broker Net Sells)` across all floor sheet transactions.
   - Confirm SMR bounded strictly within `[-1.0, +1.0]`.
2. **Stress-Test Actuarial Accuracy**:
   - Validate 95% 1-day VaR against historical market down-days (e.g., 2021-08-18 to 2022 bear cycle).
   - Validate hydrology stress algorithm against historical dry-season quarterly reports of UPPER, CHCL, and SHPC.
3. **Regulatory Accuracy**:
   - Ensure commercial banks strictly flag when CAR approaches 11% or NPL approaches 5%.
   - Ensure promoter lock-in countdown dates match official SEBON prospectus filings.
4. **Algorithmic Slicing Verification**:
   - Verify TWAP divides orders into uniform time slices and VWAP weights slices in accordance with intraday turnover curves.
   - Confirm total executed shares across all slices exactly equals the initial target order size.
5. **Code Quality & Performance**:
   - Co-execute `compile_applet` and `lint_applet` ensuring zero TypeScript compiler errors and zero lint warnings.
   - Verify 60 FPS rendering in 3D WebGL factor scenes using instanced meshes.
