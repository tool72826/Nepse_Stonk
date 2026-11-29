# Nepse Stonk Overview: Quantitative Research & Market Intelligence Workspace

## Core Architecture and Logic

Nepse Stonk operates as an institutional-grade workspace for the Nepal Stock Exchange (NEPSE), moving beyond single-pass LLM queries to combine deterministic quantitative engines, a point-in-time (PIT) SQLite data lake, contract-gated collectors, and an agentic research pipeline.

The logic flows across four tiers of orchestration:

1. **Tier 1 (Data Gathering & Domain Analysis)**: The Phase 1 prospector (`server/services/prospector/`) gathers the NEPSE company-news corpus, corporate actions, holiday calendars, and multi-year floorsheet archives through the WASM-Salter authed exchange client. Live market sync (quotes, indices, order books, floorsheet tape) flows through the real data service, while keyless connectors feed macro, hydrology, seismic, and geopolitics series into the 14-table PIT data lake.
2. **Tier 2 (Quantitative Engines & Validation)**: Hidden multi-engine cores (`multiEngineQuantCore`, `institutionalStrategyEngine`, `floorsheetIntelligenceEngine`, `exogenousContextEngine`, `intelligenceCoreEngine`) synthesize signals, playbooks, risk matrices, and predicted movers. The honest validation engine applies Deflated/Probabilistic Sharpe, 5-fold purged & embargoed walk-forward CV, floorsheet capacity tiers, and total-return benchmarking to every strategy claim. The RL core adds registry-gated tabular Q-learning portfolio allocation under the same honesty discipline.
3. **Tier 3 (Judgment & Synthesis)**: The `/api/analyze` agent pipeline assembles NEPSE-focused research instructions, grounds them with the live synchronized market baseline, and enforces a strict `ReportData` JSON schema for company dossiers. Trial registry governance (`engine-core/trial-registry.ts`) records every experiment decision — dead hypotheses stay dead.
4. **Tier 4 (Media Production)**: A post-processing step converts briefings into multi-speaker audio podcasts and automated daily video broadcasts via the GenAI TTS models, streaming directly to the React workspace.

The orchestration happens within a Node.js/Express unified server that constructs context for the engines, commands the simulation of quantitative processes, and streams execution live to the React frontend.

---

## Detailed Data Flow

### 1. Request Initiation & Agent Bootstrapping
When a user initiates an analysis from the React frontend, they supply a stock ticker and optional custom instructions. The frontend makes a POST request to `/api/analyze`.

The Express server then:
- Dynamically loads specific skill files (`.md`) from the `/agent/` directory, treating them as inline instruction context to inject specific logic (e.g., guidelines for strict fact-checking of SEBON/NRB filings, prioritizing NEPSE disclosures, and searching with `filetype:pdf` for actual regulatory documents).
- Assembles a rigid prompt enforcing the exact `ReportData` JSON output schema.
- Uses `@google/genai` to initialize an interaction session with either the default agent or the `perseus` agent depending on the user's toggle state.

### 2. Live Execution via SSE (Server-Sent Events)
The LLM interaction is handled as a stream. The agentClient maps raw managed agent stream events into frontend-friendly event types (`tool_call`, `tool_result`, `text`, `thinking`, `complete`).
- The backend streams these events (`data: {...}\n\n`) to the frontend in real-time.
- The React application parses these SSE events, mapping them to a real-time `AgentTimeline` visualization, which displays exactly what search queries the agent is running, its reasoning process, and the results it extracts from the web.

### 3. Output Exfiltration & Synthesis
Once the multi-agent reasoning completes, the agent formulates its final analysis report as a raw JSON blob matching the `ReportData` schema.
- A secondary background script is often employed to exfiltrate generated artifacts (such as the JSON output or audio podcasts) via the `/api/upload_artifact` backend endpoint, saving them in a dedicated `workspace/artifacts` directory.
- The React UI parses this JSON report and renders a rich, interactive dashboard.

### 4. Frontend Rendering Components
The React application utilizes the structured JSON to render various dynamic views:
* **Market (`home`)**: Executive market overview with inline screener, heatmap, watchlist, and slide-over chart drawer.
* **Brokers (`brokers`)**: Live floorsheet tape analytics with broker concentration and flow breakdowns.
* **Strategy (`strategy_lab`)**: Audited quantitative playbooks with the Section H validation drawer (DSR/PSR, purged CV, capacity tiers, regime attribution).
* **Pulse (`intelligence`)**: Zero-parameter predicted movers, sector rotation, and watchlist contagion alerts.
* **Risk OS (`risk_os`)**: Multi-factor portfolio risk, shock sensitivity heatmaps, Monte Carlo stress, pre-trade compliance, and Risk Copilot.
* **Research & Broadcast**: In-app NEPSE newsroom, entity-linked sentiment, and automated daily video/audio briefings.

## Safeguards and Fact-Checking Logic

Because financial data requires high fidelity, specific guardrails are injected into the agent instructions:
- **Strict Grounding**: The agent is explicitly commanded to leverage findings extracted from SEBON/NRB-compliant PDF filings alongside web searches.
- **Recency Bias**: Agents are instructed to prioritize the most current figures derived from recent corporate actions or filings over pre-training knowledge.
- **Deterministic Quant Core**: All quantitative claims (Sharpe, DSR, capacity, RL trial outcomes) are computed by zero-LLM deterministic engines, never the language model.
- **UI Disclaimers**: The frontend actively displays warning disclaimers stating that the system can make mistakes and should not be used as direct financial advice.

This multi-layered architecture ensures that Nepse Stonk operates as a transparent, trackable, and sophisticated financial intelligence engine, rather than just a simple chatbot wrapping an LLM.