# Institutional Relationship Matrix Redesign

Redesign the NEPSE Relationship Matrix to eliminate visual clutter, establish an intuitive landing experience, and provide a **Tabular Multi-Tier Dossier** as the primary view for exploring corporate interconnections across Nepal's financial market.

## User Review & Critical Decisions

> [!IMPORTANT]
> Based on user responses, the Relationship Matrix will **default to a clean, high-density Tabular Multi-Tier Dossier** instead of rendering an overwhelming 200-node graph all at once. Connected entities will be cleanly categorized under sub-headings with expandable 2nd-degree ties.

- **Confirmed Default View**: **Tabular Multi-Tier Dossier** (high-density structured table grouped by relationship category).
- **Confirmed Landing Page Architecture**: Combines **Stock Search Focus**, **Conglomerate Hub Filters** (State Funds, CG Group, IME Group, Sharda Group), and **Sector Overlap Navigation**.
- **Confirmed Clutter Prevention**: Shows 1st-degree connections under organized subheadings (Board of Directors, Cross-Holdings, Business Contracts, Broker Desks) with optional 2nd-degree expansion.

---

## 1. Overview & Core Concept

- **What It Does**: Provides a structured, actionable intelligence dashboard for NEPSE traders and analysts to discover corporate cross-holdings, shared board seats, commercial agreements, and floor-sheet broker accumulation desks.
- **Target Audience**: Institutional investors, retail traders, and quantitative financial analysts tracking market governance and corporate ties in Nepal.
- **Key Value**: Replaces chaotic all-at-once network graphs with a focused, readable Tabular Multi-Tier Dossier for any selected stock, while maintaining on-demand visual graph and path-tracing capabilities.

---

## 2. User Experience & Visual Design

### Key User Flows:
1. **Landing State**:
   - User lands on a clean, focused search header with quick-selection pills for major Nepalese Conglomerates (State/Sovereign Funds, CG Corp, IME Group, Sharda Industrial Group, Banking Consortium).
   - Selecting a stock (default: `NABIL`) immediately loads its **Tabular Multi-Tier Dossier**.
2. **Tabular Multi-Tier Dossier (Primary View)**:
   - **Header Card**: Entity name, sector, market cap, systemic centrality score, and primary citation sources.
   - **Sub-heading 1: Board of Directors & Executive Overlaps** (Table of shared chairmen, directors, and corporate board representation).
   - **Sub-heading 2: Cross-Equity Holdings & Institutional Shareholding** (Table of promoter stakes, CIT/EPF fund holdings, and parent company shares).
   - **Sub-heading 3: Business Contracts, Supply Lines & PPAs** (Table of commercial agreements, cement supply contracts, and NEA power purchase agreements).
   - **Sub-heading 4: Broker Desk Accumulation Clusters** (Table of top floor-sheet broker desks accumulating or distributing the ticker).
   - **Collapsible Section**: 2nd-Degree Extended Network ties (discover indirect connections with 1-click pivot).
3. **View Switcher (Secondary Modes)**:
   - **Focused Starburst Graph**: Renders a radial node graph centered strictly on the selected stock and its 1st/2nd degree connections.
   - **Sector Overlap Matrix**: Interactive heatmap grid cross-tabulating ties across NEPSE sectors.
   - **Path Tracer Tool**: Select Entity A and Entity B to compute the shortest evidentiary connection path.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Tabular Dossier as Default Landing View**:
  - *Chosen Approach*: Default to the Tabular Multi-Tier Dossier rather than an all-at-once 200-node visual graph.
  - *Why*: Large network graphs cause visual fatigue and obscure actionable data. Tables organized by sub-headings allow instant scanning of actionable governance insights.
  - *Alternatives Considered*: All-at-once canvas graph (rejected as too cluttered on initial load).

- **Decision 2: Sub-Heading Categorization**:
  - *Chosen Approach*: Split relationship edges into 4 strict categories: Board & Executives, Cross-Holdings, Business Contracts, and Broker Desks.
  - *Why*: Provides explicit context on *why* two entities are connected rather than generic lines.

---

## 4. Technical Architecture & Data Strategy

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Relationship Matrix View                        │
├────────────────────────────────────────────────────────────────────────┤
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │ Hero Header: Stock Search + Conglomerate Hub Filter Pills          │ │
│ └────────────────────────────────────────────────────────────────────┘ │
│ ┌────────────────────────────────────────────────────────────────────┐ │
│ │ Mode Switcher: [Dossier Table (Default)] [Starburst Graph] [Heatmap]│ │
│ └────────────────────────────────────────────────────────────────────┘ │
│ ┌─────────────────────────────┬──────────────────────────────────────┐ │
│ │ Selected Entity Overview    │ Tabular Multi-Tier Dossier           │ │
│ │ • Symbol & Market Cap       │ • Board & Executive Overlaps         │ │
│ │ • Centrality Score          │ • Cross-Equity Holdings              │ │
│ │ • 1st & 2nd Degree Counts   │ • Business Contracts & PPAs          │ │
│ │ • Primary Citations         │ • Broker Desk Accumulation           │ │
│ │                             │ • 2nd-Degree Extended Ties (Expand)  │ │
│ └─────────────────────────────┴──────────────────────────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

- **Data Sync**:
  - Extends `src/data/relationshipData.ts` with comprehensive connections across all 190+ listed stocks, including updated BOD memberships, promoter group stakes, and broker floor-sheet clusters.
- **Component File**:
  - Updates `src/components/brain/NepseRelationship2DMatrix.tsx` with clean tabular dossier structure, sub-heading sections, and optional view toggles.
