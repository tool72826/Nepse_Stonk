import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  GitBranch,
  Plus,
  Trash2,
  Save,
  Cloud,
  LogIn,
  LogOut,
  HelpCircle,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
  Activity,
  CandlestickChart,
  Layers,
  Sliders,
  Sparkles,
  ArrowUpDown
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine
} from 'recharts';
import type { User } from 'firebase/auth';
import type { NepseStock } from '../../data/nepseData';
import type { PriceAdjustmentMode } from '../../utils/priceAdjuster';
import type {
  BacktestResultPayload,
  RuleOperator,
  StrategyBlueprint,
  StrategyMetricKey,
  StrategyRuleNode,
  WalkForwardConfig,
  WalkForwardMode,
  WalkForwardObjective,
  WalkForwardResultPayload
} from '../../types/researchAndStrategy';
import { runBackendBacktest, runBackendWalkForward } from '../../services/quantMathClient';
import {
  deleteStrategyBlueprintFromCloud,
  loadStrategyBlueprintsFromCloud,
  saveBacktestRunToCloud,
  saveStrategyBlueprintToCloud,
  signInWithGoogleWorkspace,
  signOutWorkspace,
  subscribeAuthUser
} from '../../lib/firebase';
import { StrategyTradeReplayChart } from './StrategyTradeReplayChart';

interface Props {
  stocks: NepseStock[];
  initialSymbol?: string | null;
  onInspectTicker?: (symbol: string) => void;
  onOpenChart?: (symbol: string) => void;
}

const METRIC_OPTIONS: Array<{ value: StrategyMetricKey; label: string; hint: string }> = [
  { value: 'CLOSE', label: 'Close Price (NPR)', hint: 'Adjusted closing price' },
  { value: 'RSI_14', label: 'RSI (14)', hint: '0–100 momentum oscillator' },
  { value: 'EMA_9', label: 'EMA (9)', hint: 'Fast exponential moving average' },
  { value: 'EMA_20', label: 'EMA (20)', hint: 'Short-term trend EMA' },
  { value: 'EMA_50', label: 'EMA (50)', hint: 'Medium-term trend EMA' },
  { value: 'SMA_10', label: 'SMA (10)', hint: '10-session moving average' },
  { value: 'SMA_20', label: 'SMA (20)', hint: '20-session moving average' },
  { value: 'SMA_50', label: 'SMA (50)', hint: '50-session moving average' },
  { value: 'SMA_200', label: 'SMA (200)', hint: '200-session secular trend' },
  { value: 'VWAP', label: 'Rolling VWAP', hint: 'Volume-weighted fair price' },
  { value: 'BB_UPPER', label: 'Bollinger Upper', hint: 'Upper 2σ volatility envelope' },
  { value: 'BB_LOWER', label: 'Bollinger Lower', hint: 'Lower 2σ volatility envelope' },
  { value: 'SUPERTREND', label: 'SuperTrend (10,3)', hint: 'ATR trailing trend boundary' },
  { value: 'MACD_LINE', label: 'MACD Line', hint: '12 vs 26 EMA momentum diff' },
  { value: 'MACD_SIGNAL', label: 'MACD Signal', hint: '9-period MACD trigger' },
  { value: 'MACD_HIST', label: 'MACD Histogram', hint: 'Momentum expansion bar' },
  { value: 'VOLUME_RATIO_20', label: 'Volume Ratio (vs 20D)', hint: '1.5 = 50% above average vol' },
  { value: 'PCT_FROM_52W_HIGH', label: '% From 52W High', hint: '0 at high, -15 = 15% drawdown' },
  { value: 'REGIME_CODE', label: 'Market Regime (1–5)', hint: '1=Accum, 2=Bull, 3=Exhaust, 4=Crisis, 5=Recovery' },
  { value: 'REGIME_BULL_PROB', label: 'Bullish Regime Prob (%)', hint: 'Causal posterior bull likelihood' }
];

const OPERATOR_OPTIONS: Array<{ value: RuleOperator; label: string }> = [
  { value: 'GT', label: 'Is Greater Than (>)' },
  { value: 'LT', label: 'Is Less Than (<)' },
  { value: 'CROSS_ABOVE', label: 'Crosses Above (↗)' },
  { value: 'CROSS_BELOW', label: 'Crosses Below (↘)' }
];

interface StrategyPreset {
  id: string;
  title: string;
  subtitle: string;
  blueprint: Omit<StrategyBlueprint, 'symbol'>;
  wfoDefaults: Partial<WalkForwardConfig>;
}

const PRESET_LIBRARY: StrategyPreset[] = [
  {
    id: 'rsi_markov',
    title: 'RSI Dip + Regime Filter',
    subtitle: 'Buys oversold dips when regime stays constructive above 100/200 trend',
    blueprint: {
      name: 'RSI Mean Reversion + Markov Filter',
      adjustmentMode: 'adjusted',
      lookbackBars: 750,
      entryCombinator: 'AND',
      exitCombinator: 'OR',
      entryRules: [
        {
          id: 'e1',
          label: 'RSI Oversold Trigger',
          leftMetric: 'RSI_14',
          operator: 'LT',
          rightType: 'VALUE',
          rightValue: 38
        },
        {
          id: 'e2',
          label: 'Bullish Regime Likelihood',
          leftMetric: 'REGIME_BULL_PROB',
          operator: 'GT',
          rightType: 'VALUE',
          rightValue: 35
        }
      ],
      exitRules: [
        {
          id: 'x1',
          label: 'RSI Overbought Take-Profit',
          leftMetric: 'RSI_14',
          operator: 'GT',
          rightType: 'VALUE',
          rightValue: 68
        }
      ],
      riskConfig: {
        initialCapital: 500_000,
        positionSizePct: 95,
        stopLossPct: 7,
        takeProfitPct: 18,
        trailingStopPct: 0,
        maxHoldingDays: 60,
        slippageBps: 15,
        applyNepseFees: true
      }
    },
    wfoDefaults: {
      entryThresholdCandidates: [32, 36, 40, 44],
      stopLossCandidates: [5, 7, 10],
      takeProfitCandidates: [12, 18, 25],
      sweepTargetRuleIndex: 0
    }
  },
  {
    id: 'ema_golden',
    title: 'EMA 9/20 Golden Cross',
    subtitle: 'Captures sustained NEPSE uptrends with trend-following exit',
    blueprint: {
      name: 'EMA 9/20 Momentum Cross',
      adjustmentMode: 'adjusted',
      lookbackBars: 750,
      entryCombinator: 'AND',
      exitCombinator: 'OR',
      entryRules: [
        {
          id: 'e1',
          label: 'EMA 9 Crosses Above EMA 20',
          leftMetric: 'EMA_9',
          operator: 'CROSS_ABOVE',
          rightType: 'METRIC',
          rightMetric: 'EMA_20'
        },
        {
          id: 'e2',
          label: 'Volume Surge Confirmation',
          leftMetric: 'VOLUME_RATIO_20',
          operator: 'GT',
          rightType: 'VALUE',
          rightValue: 1.05
        }
      ],
      exitRules: [
        {
          id: 'x1',
          label: 'EMA 9 Crosses Below EMA 20',
          leftMetric: 'EMA_9',
          operator: 'CROSS_BELOW',
          rightType: 'METRIC',
          rightMetric: 'EMA_20'
        }
      ],
      riskConfig: {
        initialCapital: 500_000,
        positionSizePct: 95,
        stopLossPct: 8,
        takeProfitPct: 24,
        trailingStopPct: 6,
        maxHoldingDays: 90,
        slippageBps: 15,
        applyNepseFees: true
      }
    },
    wfoDefaults: {
      entryThresholdCandidates: [0.9, 1.05, 1.25],
      stopLossCandidates: [6, 8, 12],
      takeProfitCandidates: [16, 24, 32],
      sweepTargetRuleIndex: 1
    }
  },
  {
    id: 'bollinger_surge',
    title: 'Bollinger Dip + Volume Surge',
    subtitle: 'Rebounds off lower 2σ band backed by elevated floor activity',
    blueprint: {
      name: 'Bollinger Lower Band Rebound',
      adjustmentMode: 'adjusted',
      lookbackBars: 750,
      entryCombinator: 'AND',
      exitCombinator: 'OR',
      entryRules: [
        {
          id: 'e1',
          label: 'Close Below Lower Bollinger Band',
          leftMetric: 'CLOSE',
          operator: 'LT',
          rightType: 'METRIC',
          rightMetric: 'BB_LOWER'
        },
        {
          id: 'e2',
          label: 'Volume Participation Floor',
          leftMetric: 'VOLUME_RATIO_20',
          operator: 'GT',
          rightType: 'VALUE',
          rightValue: 1.1
        }
      ],
      exitRules: [
        {
          id: 'x1',
          label: 'Close Reaches Upper Band',
          leftMetric: 'CLOSE',
          operator: 'GT',
          rightType: 'METRIC',
          rightMetric: 'BB_UPPER'
        }
      ],
      riskConfig: {
        initialCapital: 500_000,
        positionSizePct: 95,
        stopLossPct: 7,
        takeProfitPct: 16,
        trailingStopPct: 0,
        maxHoldingDays: 45,
        slippageBps: 15,
        applyNepseFees: true
      }
    },
    wfoDefaults: {
      entryThresholdCandidates: [0.95, 1.1, 1.35],
      stopLossCandidates: [5, 7, 10],
      takeProfitCandidates: [12, 16, 22],
      sweepTargetRuleIndex: 1
    }
  },
  {
    id: 'supertrend_rider',
    title: 'SuperTrend Breakout Rider',
    subtitle: 'Rides multi-week trend reversals above ATR SuperTrend stop line',
    blueprint: {
      name: 'SuperTrend ATR Breakout Rider',
      adjustmentMode: 'adjusted',
      lookbackBars: 1000,
      entryCombinator: 'AND',
      exitCombinator: 'OR',
      entryRules: [
        {
          id: 'e1',
          label: 'Price Breaks Above SuperTrend',
          leftMetric: 'CLOSE',
          operator: 'CROSS_ABOVE',
          rightType: 'METRIC',
          rightMetric: 'SUPERTREND'
        },
        {
          id: 'e2',
          label: 'MACD Positive Slope',
          leftMetric: 'MACD_HIST',
          operator: 'GT',
          rightType: 'VALUE',
          rightValue: 0
        }
      ],
      exitRules: [
        {
          id: 'x1',
          label: 'Price Drops Below SuperTrend',
          leftMetric: 'CLOSE',
          operator: 'CROSS_BELOW',
          rightType: 'METRIC',
          rightMetric: 'SUPERTREND'
        }
      ],
      riskConfig: {
        initialCapital: 500_000,
        positionSizePct: 95,
        stopLossPct: 9,
        takeProfitPct: 30,
        trailingStopPct: 8,
        maxHoldingDays: 120,
        slippageBps: 15,
        applyNepseFees: true
      }
    },
    wfoDefaults: {
      entryThresholdCandidates: [-1, 0, 1.5],
      stopLossCandidates: [7, 9, 12],
      takeProfitCandidates: [20, 30, 40],
      sweepTargetRuleIndex: 1
    }
  }
];

function parseCandidateNumbers(raw: string, fallback: number[]): number[] {
  const nums = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
  return nums.length > 0 ? nums.slice(0, 6) : fallback;
}

export const StrategyLabWorkspace: React.FC<Props> = ({
  stocks,
  initialSymbol = null,
  onInspectTicker,
  onOpenChart
}) => {
  const sortedSymbols = useMemo(
    () => [...stocks].sort((a, b) => b.turnover - a.turnover),
    [stocks]
  );

  const defaultSym =
    (initialSymbol && stocks.some((s) => s.symbol === initialSymbol) && initialSymbol) ||
    sortedSymbols[0]?.symbol ||
    'NABIL';

  const [blueprint, setBlueprint] = useState<StrategyBlueprint>(() => ({
    ...PRESET_LIBRARY[0].blueprint,
    symbol: defaultSym
  }));

  const [wfoConfig, setWfoConfig] = useState<WalkForwardConfig>({
    foldCount: 5,
    inSampleRatio: 0.7,
    mode: 'ROLLING',
    objective: 'SHARPE',
    stopLossCandidates: [5, 7, 10],
    takeProfitCandidates: [12, 18, 25],
    entryThresholdCandidates: [32, 36, 40, 44],
    sweepTargetRuleIndex: 0
  });

  const [slCandidatesInput, setSlCandidatesInput] = useState('5, 7, 10');
  const [tpCandidatesInput, setTpCandidatesInput] = useState('12, 18, 25');
  const [paramCandidatesInput, setParamCandidatesInput] = useState('32, 36, 40, 44');

  const [viewportTab, setViewportTab] = useState<'equity' | 'replay' | 'wfo'>('equity');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('rsi_markov');
  const [showGuide, setShowGuide] = useState(false);

  const [backtestResult, setBacktestResult] = useState<BacktestResultPayload | null>(null);
  const [wfoResult, setWfoResult] = useState<WalkForwardResultPayload | null>(null);
  const [selectedTradeId, setSelectedTradeId] = useState<number | null>(null);
  const [tradeSortDesc, setTradeSortDesc] = useState(true);

  const [isRunningBacktest, setIsRunningBacktest] = useState(false);
  const [isRunningWfo, setIsRunningWfo] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Firebase Cloud Blueprints & Auth
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [cloudBlueprints, setCloudBlueprints] = useState<StrategyBlueprint[]>([]);
  const [isSavingCloud, setIsSavingCloud] = useState(false);

  useEffect(() => {
    const unsub = subscribeAuthUser((u) => {
      setAuthUser(u);
      if (u?.emailVerified) {
        void loadStrategyBlueprintsFromCloud()
          .then((list) => setCloudBlueprints(list))
          .catch(() => {});
      } else {
        setCloudBlueprints([]);
      }
    });
    return unsub;
  }, []);

  // Auto-run initial simulation once stocks are loaded
  useEffect(() => {
    if (!blueprint.symbol) return;
    void handleRunBacktest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLoadPreset = (presetId: string) => {
    const found = PRESET_LIBRARY.find((p) => p.id === presetId);
    if (!found) return;
    setSelectedPresetId(presetId);
    setBlueprint((prev) => ({
      ...found.blueprint,
      symbol: prev.symbol,
      entryRules: found.blueprint.entryRules.map((r) => ({ ...r })),
      exitRules: found.blueprint.exitRules.map((r) => ({ ...r })),
      riskConfig: { ...found.blueprint.riskConfig }
    }));
    const slC = found.wfoDefaults.stopLossCandidates || [5, 7, 10];
    const tpC = found.wfoDefaults.takeProfitCandidates || [12, 18, 25];
    const paramC = found.wfoDefaults.entryThresholdCandidates || [35, 40];
    setSlCandidatesInput(slC.join(', '));
    setTpCandidatesInput(tpC.join(', '));
    setParamCandidatesInput(paramC.join(', '));
    setWfoConfig((prev) => ({
      ...prev,
      stopLossCandidates: slC,
      takeProfitCandidates: tpC,
      entryThresholdCandidates: paramC,
      sweepTargetRuleIndex: found.wfoDefaults.sweepTargetRuleIndex ?? 0
    }));
  };

  const handleRunBacktest = async (overrideBlueprint?: StrategyBlueprint) => {
    const targetBp = overrideBlueprint || blueprint;
    setIsRunningBacktest(true);
    setErrorMsg(null);
    setStatusNotice(null);
    setSelectedTradeId(null);
    try {
      const res = await runBackendBacktest(targetBp);
      setBacktestResult(res);
      if (viewportTab === 'wfo' && !wfoResult) {
        setViewportTab('equity');
      }
      if (authUser?.emailVerified) {
        void saveBacktestRunToCloud({
          strategyName: targetBp.name,
          symbol: targetBp.symbol,
          backtest: res
        }).catch(() => {});
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Backtest simulation failed.');
    } finally {
      setIsRunningBacktest(false);
    }
  };

  const handleRunWalkForward = async () => {
    const parsedWfo: WalkForwardConfig = {
      ...wfoConfig,
      stopLossCandidates: parseCandidateNumbers(slCandidatesInput, [5, 7, 10]),
      takeProfitCandidates: parseCandidateNumbers(tpCandidatesInput, [12, 18, 25]),
      entryThresholdCandidates: parseCandidateNumbers(paramCandidatesInput, [35, 40])
    };
    setWfoConfig(parsedWfo);
    setIsRunningWfo(true);
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await runBackendWalkForward(blueprint, parsedWfo);
      setWfoResult(res);
      setViewportTab('wfo');
      if (authUser?.emailVerified) {
        void saveBacktestRunToCloud({
          strategyName: blueprint.name,
          symbol: blueprint.symbol,
          walkForward: res
        }).catch(() => {});
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Walk-Forward optimization failed.');
    } finally {
      setIsRunningWfo(false);
    }
  };

  const handleSaveCloudBlueprint = async () => {
    if (!authUser?.emailVerified) {
      setErrorMsg('Sign in with Google Workspace to save blueprints to your personal cloud library.');
      return;
    }
    setIsSavingCloud(true);
    setErrorMsg(null);
    try {
      const savedId = await saveStrategyBlueprintToCloud(blueprint);
      if (savedId) {
        setBlueprint((prev) => ({ ...prev, id: savedId }));
        const fresh = await loadStrategyBlueprintsFromCloud();
        setCloudBlueprints(fresh);
        setStatusNotice(`Saved "${blueprint.name}" to your cloud blueprints.`);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to save strategy blueprint.');
    } finally {
      setIsSavingCloud(false);
    }
  };

  const handleDeleteCloudBlueprint = async (id: string) => {
    try {
      await deleteStrategyBlueprintFromCloud(id);
      setCloudBlueprints((prev) => prev.filter((b) => b.id !== id));
      setStatusNotice('Blueprint removed from cloud library.');
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unable to delete blueprint.');
    }
  };

  const addRuleNode = (kind: 'entry' | 'exit') => {
    const newNode: StrategyRuleNode = {
      id: `${kind}_${Date.now()}`,
      label: kind === 'entry' ? 'Custom Entry Signal' : 'Custom Exit Signal',
      leftMetric: kind === 'entry' ? 'RSI_14' : 'RSI_14',
      operator: kind === 'entry' ? 'LT' : 'GT',
      rightType: 'VALUE',
      rightMetric: 'EMA_20',
      rightValue: kind === 'entry' ? 40 : 70
    };
    setBlueprint((prev) => ({
      ...prev,
      entryRules: kind === 'entry' ? [...prev.entryRules, newNode] : prev.entryRules,
      exitRules: kind === 'exit' ? [...prev.exitRules, newNode] : prev.exitRules
    }));
  };

  const updateRuleNode = (
    kind: 'entry' | 'exit',
    idx: number,
    patch: Partial<StrategyRuleNode>
  ) => {
    setBlueprint((prev) => {
      const list = kind === 'entry' ? [...prev.entryRules] : [...prev.exitRules];
      list[idx] = { ...list[idx], ...patch };
      return {
        ...prev,
        entryRules: kind === 'entry' ? list : prev.entryRules,
        exitRules: kind === 'exit' ? list : prev.exitRules
      };
    });
  };

  const removeRuleNode = (kind: 'entry' | 'exit', idx: number) => {
    setBlueprint((prev) => {
      const list = kind === 'entry' ? [...prev.entryRules] : [...prev.exitRules];
      if (list.length <= 1 && kind === 'entry') return prev; // require at least 1 entry rule
      list.splice(idx, 1);
      return {
        ...prev,
        entryRules: kind === 'entry' ? list : prev.entryRules,
        exitRules: kind === 'exit' ? list : prev.exitRules
      };
    });
  };

  const sortedTrades = useMemo(() => {
    const list = backtestResult?.trades || [];
    return tradeSortDesc ? [...list].reverse() : list;
  }, [backtestResult?.trades, tradeSortDesc]);

  const sampledEquityCurve = useMemo(() => {
    const curve = backtestResult?.equityCurve || [];
    if (curve.length <= 240) return curve;
    const step = Math.ceil(curve.length / 240);
    return curve.filter((_, i) => i % step === 0 || i === curve.length - 1);
  }, [backtestResult?.equityCurve]);

  const overfitBadgeStyle =
    wfoResult?.summary.overfitRiskLabel === 'ROBUST'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
      : wfoResult?.summary.overfitRiskLabel === 'MODERATE'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
      : 'bg-rose-500/15 text-rose-300 border-rose-500/40';

  return (
    <div className="max-w-[1780px] mx-auto px-4 py-4 space-y-4 font-sans">
      {/* Top Transport & Compiler Header */}
      <section className="rounded-xl border border-stone-800 bg-stone-950/90 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-display font-bold text-white flex items-center gap-2">
                <span>Strategy Lab · Blueprint Backtest &amp; Walk-Forward Engine</span>
              </h1>
              <p className="text-[11px] font-mono text-stone-400">
                Modular signal node compiler with NEPSE brokerage, SEBON, DP &amp; CGT execution physics
              </p>
            </div>
          </div>

          {/* Auth & Cloud Library Strip */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 cursor-pointer transition-colors ${
                showGuide
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-stone-900 border-stone-800 text-stone-300 hover:text-white'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
              <span>How This Works</span>
            </button>

            {authUser ? (
              <>
                <button
                  type="button"
                  onClick={handleSaveCloudBlueprint}
                  disabled={isSavingCloud}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSavingCloud ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Blueprint</span>
                </button>
                <button
                  type="button"
                  onClick={() => void signOutWorkspace()}
                  title={`Signed in as ${authUser.email || authUser.displayName || 'User'}`}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-300 flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-stone-400" />
                  <span className="hidden sm:inline">{authUser.displayName?.split(' ')[0] || 'Sign Out'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogleWorkspace().catch((e) => setErrorMsg(e?.message || 'Sign-in cancelled'))}
                className="px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-200 flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                <span>Sign In to Save Cloud Blueprints</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Investor Concept Guide */}
        {showGuide && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-stone-900/80 border border-sky-500/30 text-xs leading-relaxed text-stone-200">
            <div className="space-y-1">
              <div className="font-mono font-bold text-sky-300 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                <span>1. Node Blueprints (Like Game Logic)</span>
              </div>
              <p className="text-stone-300">
                Stack visual Entry &amp; Exit rules with <strong className="text-white">AND / OR</strong> logic without writing code. The engine evaluates every historical NEPSE session sequentially using only prior market information—never peeking into future bars.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono font-bold text-emerald-300 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                <span>2. Realistic NEPSE Execution Fees</span>
              </div>
              <p className="text-stone-300">
                Every simulated trade automatically deducts tiered NEPSE broker commission (0.27%–0.36%), 0.015% SEBON regulatory fee, रू 25 CDSC DP charge per leg, and 5%–7.5% Capital Gains Tax on realized gains.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono font-bold text-amber-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>3. Walk-Forward Testing Prevents Lucky Fits</span>
              </div>
              <p className="text-stone-300">
                Instead of memorizing past charts, Walk-Forward splits history into multiple time folds: it learns the best Stop-Loss, Take-Profit &amp; entry thresholds on an <em>In-Sample</em> window, then tests them blind on the upcoming <em>Out-of-Sample</em> window.
              </p>
            </div>
          </div>
        )}

        {/* Primary Strategy Controls Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-2.5 pt-2 border-t border-stone-800/80 text-xs font-mono">
          {/* Ticker Selector */}
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-stone-400">Target Stock</span>
            <select
              value={blueprint.symbol}
              onChange={(e) => {
                const nextSym = e.target.value;
                const nextBp = { ...blueprint, symbol: nextSym };
                setBlueprint(nextBp);
                void handleRunBacktest(nextBp);
              }}
              className="bg-stone-900 border border-stone-800 rounded-lg px-2.5 py-2 text-white outline-none focus:border-sky-500 cursor-pointer"
            >
              {sortedSymbols.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.name.slice(0, 26)} (रू {s.ltp.toFixed(0)})
                </option>
              ))}
            </select>
          </label>

          {/* Preset Library */}
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-stone-400">Preset Blueprint</span>
            <select
              value={selectedPresetId}
              onChange={(e) => handleLoadPreset(e.target.value)}
              className="bg-stone-900 border border-stone-800 rounded-lg px-2.5 py-2 text-sky-300 outline-none focus:border-sky-500 cursor-pointer"
            >
              {PRESET_LIBRARY.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>

          {/* Strategy Name */}
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase text-stone-400">Blueprint Title</span>
            <input
              type="text"
              value={blueprint.name}
              onChange={(e) => setBlueprint((prev) => ({ ...prev, name: e.target.value }))}
              className="bg-stone-900 border border-stone-800 rounded-lg px-2.5 py-2 text-white outline-none focus:border-sky-500"
            />
          </label>

          {/* Lookback & Price Basis */}
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase text-stone-400">History Bars</span>
              <select
                value={blueprint.lookbackBars}
                onChange={(e) =>
                  setBlueprint((prev) => ({ ...prev, lookbackBars: Number(e.target.value) }))
                }
                className="bg-stone-900 border border-stone-800 rounded-lg px-2 py-2 text-stone-200 outline-none cursor-pointer"
              >
                <option value={250}>250 Bars (~1Y)</option>
                <option value={500}>500 Bars (~2Y)</option>
                <option value={750}>750 Bars (~3Y)</option>
                <option value={1250}>1250 Bars (~5Y)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase text-stone-400">Price Basis</span>
              <select
                value={blueprint.adjustmentMode}
                onChange={(e) =>
                  setBlueprint((prev) => ({
                    ...prev,
                    adjustmentMode: e.target.value as PriceAdjustmentMode
                  }))
                }
                className="bg-stone-900 border border-stone-800 rounded-lg px-2 py-2 text-stone-200 outline-none cursor-pointer"
              >
                <option value="adjusted">Adj (Bonus+R)</option>
                <option value="total_return">Total Return</option>
                <option value="unadjusted">Raw Prints</option>
              </select>
            </label>
          </div>

          {/* Primary Action Buttons */}
          <div className="xl:col-span-2 flex items-end gap-2">
            <button
              type="button"
              onClick={() => void handleRunBacktest()}
              disabled={isRunningBacktest || isRunningWfo}
              className="flex-1 py-2 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-black font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isRunningBacktest ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-black" />
              )}
              <span>Run Backtest</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRunWalkForward()}
              disabled={isRunningWfo || isRunningBacktest}
              className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isRunningWfo ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Walk-Forward</span>
            </button>
          </div>
        </div>

        {/* Cloud Saved Blueprints Tray */}
        {cloudBlueprints.length > 0 && (
          <div className="flex items-center gap-2 pt-2 border-t border-stone-800/80 overflow-x-auto no-scrollbar text-[11px] font-mono">
            <span className="text-stone-400 flex items-center gap-1 shrink-0">
              <Cloud className="w-3.5 h-3.5 text-sky-400" />
              <span>Cloud Blueprints:</span>
            </span>
            {cloudBlueprints.map((cb) => (
              <div
                key={cb.id}
                className="flex items-center gap-1 px-2 py-1 rounded bg-stone-900 border border-stone-800 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    setBlueprint(cb);
                    void handleRunBacktest(cb);
                  }}
                  className="text-stone-200 hover:text-sky-300 cursor-pointer"
                >
                  <span className="text-sky-400 font-bold">{cb.symbol}</span> · {cb.name}
                </button>
                {cb.id && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteCloudBlueprint(cb.id!)}
                    aria-label="Delete saved blueprint"
                    className="text-stone-500 hover:text-rose-400 pl-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {(errorMsg || statusNotice) && (
          <div
            className={`px-3 py-2 rounded-lg border text-xs font-mono flex items-center justify-between ${
              errorMsg
                ? 'bg-rose-950/30 border-rose-500/40 text-rose-300'
                : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
            }`}
          >
            <span>{errorMsg || statusNotice}</span>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setStatusNotice(null);
              }}
              className="underline text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
      </section>

      {/* Main 3-Column Unreal-Style Blueprint Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE (4 cols): Blueprint Rule Node Graph & Physics Parameters */}
        <div className="xl:col-span-4 space-y-4">
          {/* ENTRY TRIGGER NODES */}
          <section className="rounded-xl border border-stone-800 bg-stone-950/90 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-300">
                  Entry Signal Nodes ({blueprint.entryRules.length})
                </h2>
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded bg-stone-900 border border-stone-800 text-[10px] font-mono">
                {(['AND', 'OR'] as const).map((comb) => (
                  <button
                    key={comb}
                    type="button"
                    onClick={() => setBlueprint((prev) => ({ ...prev, entryCombinator: comb }))}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      blueprint.entryCombinator === comb
                        ? 'bg-emerald-500 text-black font-bold'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {comb}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {blueprint.entryRules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className="relative p-2.5 rounded-lg bg-stone-900/90 border border-emerald-500/25 space-y-2 text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">
                        IN #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={rule.label}
                        onChange={(e) => updateRuleNode('entry', idx, { label: e.target.value })}
                        className="bg-transparent text-white font-semibold outline-none truncate border-b border-transparent focus:border-stone-700"
                      />
                    </div>
                    {blueprint.entryRules.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeRuleNode('entry', idx)}
                        aria-label="Remove entry rule"
                        className="text-stone-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={rule.leftMetric}
                      onChange={(e) =>
                        updateRuleNode('entry', idx, {
                          leftMetric: e.target.value as StrategyMetricKey
                        })
                      }
                      className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-stone-100 outline-none"
                    >
                      {METRIC_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        updateRuleNode('entry', idx, {
                          operator: e.target.value as RuleOperator
                        })
                      }
                      className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-sky-300 outline-none"
                    >
                      {OPERATOR_OPTIONS.map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      value={rule.rightType}
                      onChange={(e) =>
                        updateRuleNode('entry', idx, {
                          rightType: e.target.value as 'METRIC' | 'VALUE'
                        })
                      }
                      className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-stone-300 outline-none"
                    >
                      <option value="VALUE">Threshold</option>
                      <option value="METRIC">Indicator</option>
                    </select>

                    {rule.rightType === 'METRIC' ? (
                      <select
                        value={rule.rightMetric || 'EMA_20'}
                        onChange={(e) =>
                          updateRuleNode('entry', idx, {
                            rightMetric: e.target.value as StrategyMetricKey
                          })
                        }
                        className="col-span-2 bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-amber-300 outline-none"
                      >
                        {METRIC_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        step="0.5"
                        value={rule.rightValue ?? 40}
                        onChange={(e) =>
                          updateRuleNode('entry', idx, { rightValue: Number(e.target.value) })
                        }
                        className="col-span-2 bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-amber-300 tabular-nums outline-none"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => addRuleNode('entry')}
              className="w-full py-1.5 rounded-lg border border-dashed border-emerald-500/40 hover:bg-emerald-500/10 text-emerald-300 text-xs font-mono flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Entry Trigger Node</span>
            </button>
          </section>

          {/* EXIT TRIGGER NODES */}
          <section className="rounded-xl border border-stone-800 bg-stone-950/90 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
                <h2 className="text-xs font-mono font-bold uppercase tracking-wider text-rose-300">
                  Exit Signal Nodes ({blueprint.exitRules.length})
                </h2>
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded bg-stone-900 border border-stone-800 text-[10px] font-mono">
                {(['AND', 'OR'] as const).map((comb) => (
                  <button
                    key={comb}
                    type="button"
                    onClick={() => setBlueprint((prev) => ({ ...prev, exitCombinator: comb }))}
                    className={`px-2 py-0.5 rounded cursor-pointer ${
                      blueprint.exitCombinator === comb
                        ? 'bg-rose-500 text-black font-bold'
                        : 'text-stone-400 hover:text-white'
                    }`}
                  >
                    {comb}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {blueprint.exitRules.map((rule, idx) => (
                <div
                  key={rule.id}
                  className="p-2.5 rounded-lg bg-stone-900/90 border border-rose-500/25 space-y-2 text-xs font-mono"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 text-[10px] font-bold">
                        OUT #{idx + 1}
                      </span>
                      <input
                        type="text"
                        value={rule.label}
                        onChange={(e) => updateRuleNode('exit', idx, { label: e.target.value })}
                        className="bg-transparent text-white font-semibold outline-none truncate border-b border-transparent focus:border-stone-700"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeRuleNode('exit', idx)}
                      aria-label="Remove exit rule"
                      className="text-stone-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={rule.leftMetric}
                      onChange={(e) =>
                        updateRuleNode('exit', idx, {
                          leftMetric: e.target.value as StrategyMetricKey
                        })
                      }
                      className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-stone-100 outline-none"
                    >
                      {METRIC_OPTIONS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        updateRuleNode('exit', idx, {
                          operator: e.target.value as RuleOperator
                        })
                      }
                      className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-sky-300 outline-none"
                    >
                      {OPERATOR_OPTIONS.map((op) => (
                        <option key={op.value} value={op.value}>
                          {op.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <select
                      value={rule.rightType}
                      onChange={(e) =>
                        updateRuleNode('exit', idx, {
                          rightType: e.target.value as 'METRIC' | 'VALUE'
                        })
                      }
                      className="bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-stone-300 outline-none"
                    >
                      <option value="VALUE">Threshold</option>
                      <option value="METRIC">Indicator</option>
                    </select>

                    {rule.rightType === 'METRIC' ? (
                      <select
                        value={rule.rightMetric || 'EMA_20'}
                        onChange={(e) =>
                          updateRuleNode('exit', idx, {
                            rightMetric: e.target.value as StrategyMetricKey
                          })
                        }
                        className="col-span-2 bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-amber-300 outline-none"
                      >
                        {METRIC_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="number"
                        step="0.5"
                        value={rule.rightValue ?? 70}
                        onChange={(e) =>
                          updateRuleNode('exit', idx, { rightValue: Number(e.target.value) })
                        }
                        className="col-span-2 bg-stone-950 border border-stone-800 rounded px-2 py-1 text-[11px] text-amber-300 tabular-nums outline-none"
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => addRuleNode('exit')}
              className="w-full py-1.5 rounded-lg border border-dashed border-rose-500/40 hover:bg-rose-500/10 text-rose-300 text-xs font-mono flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Exit Trigger Node</span>
            </button>
          </section>

          {/* EXECUTION PHYSICS & WALK-FORWARD SWEEP GRID */}
          <section className="rounded-xl border border-stone-800 bg-stone-950/90 p-3.5 space-y-3 text-xs font-mono">
            <div className="flex items-center gap-2 text-sky-300 font-bold uppercase tracking-wider">
              <Sliders className="w-3.5 h-3.5" />
              <span>Risk &amp; NEPSE Execution Physics</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[10px] text-stone-400">Capital (NPR)</span>
                <input
                  type="number"
                  step={50000}
                  value={blueprint.riskConfig.initialCapital}
                  onChange={(e) =>
                    setBlueprint((p) => ({
                      ...p,
                      riskConfig: { ...p.riskConfig, initialCapital: Number(e.target.value) }
                    }))
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-white tabular-nums outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-stone-400">Allocation %</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={blueprint.riskConfig.positionSizePct}
                  onChange={(e) =>
                    setBlueprint((p) => ({
                      ...p,
                      riskConfig: { ...p.riskConfig, positionSizePct: Number(e.target.value) }
                    }))
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-white tabular-nums outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-stone-400">Stop Loss % (0=Off)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={blueprint.riskConfig.stopLossPct}
                  onChange={(e) =>
                    setBlueprint((p) => ({
                      ...p,
                      riskConfig: { ...p.riskConfig, stopLossPct: Number(e.target.value) }
                    }))
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-rose-300 tabular-nums outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-stone-400">Take Profit % (0=Off)</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={blueprint.riskConfig.takeProfitPct}
                  onChange={(e) =>
                    setBlueprint((p) => ({
                      ...p,
                      riskConfig: { ...p.riskConfig, takeProfitPct: Number(e.target.value) }
                    }))
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-emerald-300 tabular-nums outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-stone-400">Trailing Stop %</span>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  value={blueprint.riskConfig.trailingStopPct}
                  onChange={(e) =>
                    setBlueprint((p) => ({
                      ...p,
                      riskConfig: { ...p.riskConfig, trailingStopPct: Number(e.target.value) }
                    }))
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-amber-300 tabular-nums outline-none"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-stone-400">Max Hold Days</span>
                <input
                  type="number"
                  min={0}
                  value={blueprint.riskConfig.maxHoldingDays}
                  onChange={(e) =>
                    setBlueprint((p) => ({
                      ...p,
                      riskConfig: { ...p.riskConfig, maxHoldingDays: Number(e.target.value) }
                    }))
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-white tabular-nums outline-none"
                />
              </label>
            </div>

            <label className="flex items-center justify-between p-2 rounded-lg bg-stone-900/70 border border-stone-800 cursor-pointer">
              <span className="text-[11px] text-stone-200">
                Include NEPSE Commission + SEBON + DP + CGT
              </span>
              <input
                type="checkbox"
                checked={blueprint.riskConfig.applyNepseFees}
                onChange={(e) =>
                  setBlueprint((p) => ({
                    ...p,
                    riskConfig: { ...p.riskConfig, applyNepseFees: e.target.checked }
                  }))
                }
                className="accent-sky-500 w-4 h-4"
              />
            </label>

            {/* Walk-Forward Sweep Parameters */}
            <div className="pt-3 border-t border-stone-800 space-y-2.5">
              <div className="flex items-center gap-2 text-amber-300 font-bold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Walk-Forward Optimization Grid</span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-stone-400">Window Mode</span>
                  <select
                    value={wfoConfig.mode}
                    onChange={(e) =>
                      setWfoConfig((p) => ({ ...p, mode: e.target.value as WalkForwardMode }))
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-white outline-none"
                  >
                    <option value="ROLLING">Rolling</option>
                    <option value="ANCHORED">Anchored</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-stone-400">Folds (3–8)</span>
                  <select
                    value={wfoConfig.foldCount}
                    onChange={(e) =>
                      setWfoConfig((p) => ({ ...p, foldCount: Number(e.target.value) }))
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-white outline-none"
                  >
                    {[3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} Folds
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-stone-400">Objective</span>
                  <select
                    value={wfoConfig.objective}
                    onChange={(e) =>
                      setWfoConfig((p) => ({
                        ...p,
                        objective: e.target.value as WalkForwardObjective
                      }))
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-amber-300 outline-none"
                  >
                    <option value="SHARPE">Sharpe</option>
                    <option value="RETURN">Net Return</option>
                    <option value="CALMAR">Calmar</option>
                    <option value="PROFIT_FACTOR">Profit Factor</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-stone-400">SL % Sweep List</span>
                  <input
                    type="text"
                    value={slCandidatesInput}
                    onChange={(e) => setSlCandidatesInput(e.target.value)}
                    placeholder="5, 7, 10"
                    className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-stone-200 outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-stone-400">TP % Sweep List</span>
                  <input
                    type="text"
                    value={tpCandidatesInput}
                    onChange={(e) => setTpCandidatesInput(e.target.value)}
                    placeholder="12, 18, 25"
                    className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-stone-200 outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[10px] text-stone-400">
                  Entry Threshold Sweep (Applied to Node #{wfoConfig.sweepTargetRuleIndex + 1} if numeric)
                </span>
                <input
                  type="text"
                  value={paramCandidatesInput}
                  onChange={(e) => setParamCandidatesInput(e.target.value)}
                  placeholder="32, 36, 40, 44"
                  className="w-full bg-stone-900 border border-stone-800 rounded px-2 py-1.5 text-stone-200 outline-none"
                />
              </label>
            </div>
          </section>
        </div>

        {/* CENTER + RIGHT WORKSPACE (8 cols) */}
        <div className="xl:col-span-8 space-y-4">
          {/* Viewport Switcher & Quick Links */}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl border border-stone-800 bg-stone-950/90">
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-900 border border-stone-800 text-xs font-mono">
              <button
                type="button"
                onClick={() => setViewportTab('equity')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewportTab === 'equity'
                    ? 'bg-sky-500 text-black font-bold'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Equity &amp; Drawdown</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportTab('replay')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewportTab === 'replay'
                    ? 'bg-emerald-500 text-black font-bold'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                <CandlestickChart className="w-3.5 h-3.5" />
                <span>Trade Replay ({backtestResult?.trades.length || 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportTab('wfo')}
                className={`px-3 py-1.5 rounded-md flex items-center gap-1.5 cursor-pointer transition-colors ${
                  viewportTab === 'wfo'
                    ? 'bg-amber-500 text-black font-bold'
                    : 'text-stone-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Walk-Forward Matrix</span>
              </button>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono">
              {onInspectTicker && (
                <button
                  type="button"
                  onClick={() => onInspectTicker(blueprint.symbol)}
                  className="px-2.5 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-800 text-sky-300 cursor-pointer"
                >
                  Open {blueprint.symbol} Dossier
                </button>
              )}
              {onOpenChart && (
                <button
                  type="button"
                  onClick={() => onOpenChart(blueprint.symbol)}
                  className="px-2.5 py-1 rounded bg-stone-900 hover:bg-stone-800 border border-stone-800 text-amber-300 cursor-pointer"
                >
                  Live Technical Chart
                </button>
              )}
            </div>
          </div>

          {/* VIEWPORT PANEL */}
          <section className="rounded-xl border border-stone-800 bg-stone-950/90 p-4 space-y-4">
            {viewportTab === 'equity' && (
              <>
                {isRunningBacktest && !backtestResult ? (
                  <div className="h-[420px] flex flex-col items-center justify-center gap-2 text-xs font-mono text-stone-400">
                    <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
                    <span>Simulating historical fills and NEPSE tax/commission ledger...</span>
                  </div>
                ) : !backtestResult ? (
                  <div className="h-[360px] flex items-center justify-center text-xs font-mono text-stone-500">
                    Click &quot;Run Backtest&quot; to simulate this strategy blueprint.
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <div>
                        <span className="text-white font-bold">{backtestResult.symbol}</span>{' '}
                        <span className="text-stone-400">
                          · {backtestResult.barsEvaluated} sessions ({backtestResult.startDate} to {backtestResult.endDate})
                        </span>
                      </div>
                      <span className="text-stone-400">
                        Strategy vs Buy-and-Hold vs NEPSE Index
                      </span>
                    </div>

                    <div className="h-[280px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={sampledEquityCurve} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid stroke="#1c1917" strokeDasharray="3 3" />
                          <XAxis
                            dataKey="date"
                            tick={{ fill: '#78716c', fontSize: 10 }}
                            minTickGap={36}
                          />
                          <YAxis
                            tick={{ fill: '#a8a29e', fontSize: 10 }}
                            width={68}
                            tickFormatter={(v) => `रू ${(Number(v) / 1000).toFixed(0)}k`}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0c0a09',
                              borderColor: '#292524',
                              fontSize: 11,
                              fontFamily: 'monospace'
                            }}
                            formatter={(val: any, name: any) => [
                              `रू ${Number(val).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
                              name
                            ]}
                          />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                          <Line
                            type="monotone"
                            dataKey="strategyEquity"
                            name="Blueprint Strategy"
                            stroke="#38bdf8"
                            strokeWidth={2.2}
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="buyHoldEquity"
                            name={`${backtestResult.symbol} Buy & Hold`}
                            stroke="#a8a29e"
                            strokeWidth={1.6}
                            strokeDasharray="4 3"
                            dot={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="benchmarkEquity"
                            name="NEPSE Index"
                            stroke="#f59e0b"
                            strokeWidth={1.4}
                            dot={false}
                            connectNulls
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>

                    {/* Underwater Drawdown Chart */}
                    <div className="h-[140px] w-full pt-2 border-t border-stone-800/80">
                      <div className="text-[10px] font-mono uppercase text-stone-400 mb-1">
                        Underwater Drawdown (% Peak-to-Trough)
                      </div>
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={sampledEquityCurve} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid stroke="#1c1917" strokeDasharray="3 3" />
                          <XAxis dataKey="date" hide />
                          <YAxis
                            tick={{ fill: '#f43f5e', fontSize: 10 }}
                            width={68}
                            tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: '#0c0a09',
                              borderColor: '#292524',
                              fontSize: 11,
                              fontFamily: 'monospace'
                            }}
                            formatter={(v: any) => [`${Number(v).toFixed(2)}%`, 'Drawdown']}
                          />
                          <ReferenceLine y={0} stroke="#44403c" />
                          <Area
                            type="monotone"
                            dataKey="drawdownPct"
                            stroke="#f43f5e"
                            fill="#f43f5e"
                            fillOpacity={0.22}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </>
            )}

            {viewportTab === 'replay' && (
              <StrategyTradeReplayChart
                symbol={backtestResult?.symbol || blueprint.symbol}
                candles={backtestResult?.candles || []}
                trades={backtestResult?.trades || []}
                selectedTradeId={selectedTradeId}
              />
            )}

            {viewportTab === 'wfo' && (
              <div className="space-y-4">
                {isRunningWfo ? (
                  <div className="h-[400px] flex flex-col items-center justify-center gap-2 text-xs font-mono text-stone-400">
                    <Loader2 className="w-6 h-6 animate-spin text-amber-400" />
                    <span>
                      Running chronological {wfoConfig.mode} Walk-Forward grid across {wfoConfig.foldCount} folds...
                    </span>
                  </div>
                ) : !wfoResult ? (
                  <div className="h-[360px] flex flex-col items-center justify-center gap-3 text-center p-6">
                    <Sparkles className="w-8 h-8 text-amber-400" />
                    <div className="text-sm font-bold text-white">
                      No Walk-Forward Validation Run Yet
                    </div>
                    <p className="text-xs text-stone-400 max-w-md leading-relaxed">
                      Click <strong className="text-amber-300">Walk-Forward</strong> above to test whether your strategy holds up on unseen future data slices after optimizing parameters inside each prior fold.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleRunWalkForward()}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-mono font-bold cursor-pointer"
                    >
                      Run {wfoConfig.foldCount}-Fold Walk-Forward Now
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Overfit / Robustness Verdict */}
                    <div className="p-3 rounded-xl bg-stone-900/70 border border-stone-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5 text-xs">
                        {wfoResult.summary.overfitRiskLabel === 'ROBUST' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : wfoResult.summary.overfitRiskLabel === 'MODERATE' ? (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-bold text-white font-mono">
                            Walk-Forward Efficiency: {wfoResult.summary.walkForwardEfficiencyPct.toFixed(1)}% · Tested {wfoResult.combinationsTestedPerFold} combos/fold
                          </div>
                          <p className="text-stone-300 mt-0.5">{wfoResult.summary.diagnosticVerdict}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${overfitBadgeStyle}`}>
                        {wfoResult.summary.overfitRiskLabel.replace('_', ' ')}
                      </span>
                    </div>

                    {/* In-Sample vs Out-of-Sample Fold Chart + Stitched OOS Equity */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      <div className="h-[220px]">
                        <div className="text-[11px] font-mono text-stone-400 mb-1">
                          In-Sample vs Out-of-Sample Return % Per Fold
                        </div>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={wfoResult.folds.map((f) => ({
                              fold: `Fold ${f.foldIndex}`,
                              isReturn: f.isReturnPct,
                              oosReturn: f.oosReturnPct
                            }))}
                          >
                            <CartesianGrid stroke="#1c1917" strokeDasharray="3 3" />
                            <XAxis dataKey="fold" tick={{ fill: '#a8a29e', fontSize: 10 }} />
                            <YAxis tick={{ fill: '#a8a29e', fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#0c0a09',
                                borderColor: '#292524',
                                fontSize: 11,
                                fontFamily: 'monospace'
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <ReferenceLine y={0} stroke="#44403c" />
                            <Bar dataKey="isReturn" name="In-Sample %" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                            <Bar dataKey="oosReturn" name="Out-of-Sample %" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="h-[220px]">
                        <div className="text-[11px] font-mono text-stone-400 mb-1">
                          Stitched Out-of-Sample Equity vs Buy-and-Hold
                        </div>
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={wfoResult.stitchedCurve}>
                            <CartesianGrid stroke="#1c1917" strokeDasharray="3 3" />
                            <XAxis dataKey="date" tick={{ fill: '#78716c', fontSize: 10 }} minTickGap={30} />
                            <YAxis
                              tick={{ fill: '#a8a29e', fontSize: 10 }}
                              tickFormatter={(v) => `${(Number(v) / 1000).toFixed(0)}k`}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#0c0a09',
                                borderColor: '#292524',
                                fontSize: 11,
                                fontFamily: 'monospace'
                              }}
                            />
                            <Legend wrapperStyle={{ fontSize: 11 }} />
                            <Line type="monotone" dataKey="oosEquity" name="Stitched OOS" stroke="#10b981" strokeWidth={2} dot={false} />
                            <Line type="monotone" dataKey="buyHoldEquity" name="Buy & Hold" stroke="#78716c" strokeDasharray="4 3" dot={false} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Fold Stability Ledger Table */}
                    <div className="overflow-x-auto border border-stone-800 rounded-lg">
                      <table className="w-full text-left text-[11px] font-mono tabular-nums">
                        <thead className="bg-stone-900/90 text-stone-400 border-b border-stone-800">
                          <tr>
                            <th className="py-2 px-2.5">Fold</th>
                            <th className="py-2 px-2.5">In-Sample Window</th>
                            <th className="py-2 px-2.5">Out-of-Sample Window</th>
                            <th className="py-2 px-2.5">Optimal SL/TP/Param</th>
                            <th className="py-2 px-2.5 text-right">IS Ret</th>
                            <th className="py-2 px-2.5 text-right">OOS Ret</th>
                            <th className="py-2 px-2.5 text-right">OOS MaxDD</th>
                            <th className="py-2 px-2.5 text-right">Trades</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-800/70">
                          {wfoResult.folds.map((fold) => (
                            <tr key={fold.foldIndex} className="hover:bg-stone-900/50">
                              <td className="py-1.5 px-2.5 font-bold text-white">#{fold.foldIndex}</td>
                              <td className="py-1.5 px-2.5 text-stone-400">
                                {fold.isStartDate} → {fold.isEndDate}
                              </td>
                              <td className="py-1.5 px-2.5 text-stone-300">
                                {fold.oosStartDate} → {fold.oosEndDate}
                              </td>
                              <td className="py-1.5 px-2.5 text-amber-300">
                                SL {fold.selectedParams.stopLossPct}% · TP {fold.selectedParams.takeProfitPct}%
                                {fold.selectedParams.entryThreshold !== null
                                  ? ` · T ${fold.selectedParams.entryThreshold}`
                                  : ''}
                              </td>
                              <td className={`py-1.5 px-2.5 text-right ${fold.isReturnPct >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
                                {fold.isReturnPct >= 0 ? '+' : ''}{fold.isReturnPct.toFixed(1)}%
                              </td>
                              <td className={`py-1.5 px-2.5 text-right font-bold ${fold.oosReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {fold.oosReturnPct >= 0 ? '+' : ''}{fold.oosReturnPct.toFixed(1)}%
                              </td>
                              <td className="py-1.5 px-2.5 text-right text-rose-400">
                                {fold.oosMaxDrawdownPct.toFixed(1)}%
                              </td>
                              <td className="py-1.5 px-2.5 text-right text-stone-300">{fold.oosTrades}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* TELEMETRY METRICS & DIAGNOSTIC LEDGER */}
          {backtestResult && (
            <section className="rounded-xl border border-stone-800 bg-stone-950/90 p-4 space-y-4">
              {/* Verdict Banner */}
              <div className="p-3 rounded-lg bg-stone-900/70 border border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-stone-200 leading-relaxed">{backtestResult.diagnosticVerdict}</div>
                <span className="font-mono text-[11px] text-stone-400 shrink-0 tabular-nums">
                  Final Equity: <strong className="text-white">रू {backtestResult.metrics.finalEquityNpr.toLocaleString()}</strong>
                </span>
              </div>

              {/* 8 KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Net Strategy Return</div>
                  <div className={`text-base font-bold mt-0.5 ${backtestResult.metrics.netReturnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {backtestResult.metrics.netReturnPct >= 0 ? '+' : ''}{backtestResult.metrics.netReturnPct.toFixed(2)}%
                  </div>
                  <div className="text-[10px] text-stone-500">CAGR {backtestResult.metrics.cagrPct.toFixed(1)}%</div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Alpha vs Buy &amp; Hold</div>
                  <div className={`text-base font-bold mt-0.5 ${backtestResult.metrics.alphaVsBuyHoldPct >= 0 ? 'text-sky-300' : 'text-amber-300'}`}>
                    {backtestResult.metrics.alphaVsBuyHoldPct >= 0 ? '+' : ''}{backtestResult.metrics.alphaVsBuyHoldPct.toFixed(2)}%
                  </div>
                  <div className="text-[10px] text-stone-500">B&amp;H: {backtestResult.metrics.buyHoldReturnPct.toFixed(1)}%</div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Sharpe / Sortino</div>
                  <div className="text-base font-bold text-white mt-0.5">
                    {backtestResult.metrics.sharpeRatio.toFixed(2)} <span className="text-xs text-stone-400">/ {backtestResult.metrics.sortinoRatio.toFixed(2)}</span>
                  </div>
                  <div className="text-[10px] text-stone-500">Calmar: {backtestResult.metrics.calmarRatio.toFixed(2)}</div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Max Drawdown</div>
                  <div className="text-base font-bold text-rose-400 mt-0.5">
                    {backtestResult.metrics.maxDrawdownPct.toFixed(2)}%
                  </div>
                  <div className="text-[10px] text-stone-500">Exposure: {backtestResult.metrics.exposurePct.toFixed(1)}%</div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Win Rate</div>
                  <div className="text-base font-bold text-emerald-300 mt-0.5">
                    {backtestResult.metrics.winRatePct.toFixed(1)}%
                  </div>
                  <div className="text-[10px] text-stone-500">
                    {backtestResult.metrics.winningTrades}W / {backtestResult.metrics.losingTrades}L
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Profit Factor</div>
                  <div className="text-base font-bold text-white mt-0.5">
                    {backtestResult.metrics.profitFactor.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-stone-500">
                    Expectancy: रू {backtestResult.metrics.expectancyNpr.toFixed(0)}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">Total Trades &amp; Hold</div>
                  <div className="text-base font-bold text-stone-100 mt-0.5">
                    {backtestResult.metrics.totalTrades} trades
                  </div>
                  <div className="text-[10px] text-stone-500">Avg {backtestResult.metrics.avgHoldingDays.toFixed(1)}d hold</div>
                </div>

                <div className="p-2.5 rounded-lg bg-stone-900/70 border border-stone-800/80">
                  <div className="text-[10px] uppercase text-stone-400">NEPSE Fees + CGT Paid</div>
                  <div className="text-base font-bold text-amber-300 mt-0.5">
                    रू {(backtestResult.metrics.totalFeesPaidNpr + backtestResult.metrics.totalCgtPaidNpr).toLocaleString()}
                  </div>
                  <div className="text-[10px] text-stone-500">
                    Tax: रू {backtestResult.metrics.totalCgtPaidNpr.toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Executed Trade Ledger */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-stone-300 font-bold">
                    Simulated Trade Execution Ledger ({sortedTrades.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTradeSortDesc((v) => !v)}
                    className="text-[11px] font-mono text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowUpDown className="w-3 h-3" />
                    <span>{tradeSortDesc ? 'Latest First' : 'Oldest First'}</span>
                  </button>
                </div>

                {sortedTrades.length === 0 ? (
                  <div className="p-4 rounded-lg border border-stone-800 text-xs font-mono text-stone-400 text-center">
                    No trades triggered under current entry rule thresholds over this test horizon.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[260px] overflow-y-auto border border-stone-800 rounded-lg">
                    <table className="w-full text-left text-[11px] font-mono tabular-nums">
                      <thead className="sticky top-0 bg-stone-900 text-stone-400 border-b border-stone-800">
                        <tr>
                          <th className="py-1.5 px-2.5">#</th>
                          <th className="py-1.5 px-2.5">Entry</th>
                          <th className="py-1.5 px-2.5">Exit</th>
                          <th className="py-1.5 px-2.5 text-right">Shares</th>
                          <th className="py-1.5 px-2.5 text-right">Days</th>
                          <th className="py-1.5 px-2.5">Exit Reason</th>
                          <th className="py-1.5 px-2.5 text-right">Fees+CGT</th>
                          <th className="py-1.5 px-2.5 text-right">Net P&amp;L</th>
                          <th className="py-1.5 px-2.5 text-right">Return</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-800/70">
                        {sortedTrades.map((t) => {
                          const isSel = selectedTradeId === t.id;
                          return (
                            <tr
                              key={t.id}
                              onClick={() => {
                                setSelectedTradeId(t.id);
                                setViewportTab('replay');
                              }}
                              title="Click to inspect this trade on the candlestick replay chart"
                              className={`cursor-pointer transition-colors ${
                                isSel ? 'bg-sky-500/15' : 'hover:bg-stone-900/60'
                              }`}
                            >
                              <td className="py-1.5 px-2.5 text-stone-400">#{t.id}</td>
                              <td className="py-1.5 px-2.5 text-stone-200">
                                {t.entryDate} <span className="text-stone-500">@ {t.entryPrice.toFixed(1)}</span>
                              </td>
                              <td className="py-1.5 px-2.5 text-stone-200">
                                {t.exitDate} <span className="text-stone-500">@ {t.exitPrice.toFixed(1)}</span>
                              </td>
                              <td className="py-1.5 px-2.5 text-right text-stone-300">{t.shares}</td>
                              <td className="py-1.5 px-2.5 text-right text-stone-400">{t.holdingDays}d</td>
                              <td className="py-1.5 px-2.5 text-stone-300">{t.exitReason}</td>
                              <td className="py-1.5 px-2.5 text-right text-amber-300">
                                रू {(t.feesNpr + t.cgtNpr).toFixed(0)}
                              </td>
                              <td className={`py-1.5 px-2.5 text-right font-bold ${t.netPnlNpr >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {t.netPnlNpr >= 0 ? '+' : ''}रू {t.netPnlNpr.toLocaleString()}
                              </td>
                              <td className={`py-1.5 px-2.5 text-right font-bold ${t.returnPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {t.returnPct >= 0 ? '+' : ''}{t.returnPct.toFixed(2)}%
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
