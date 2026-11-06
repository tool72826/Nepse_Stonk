import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  Bell,
  Zap,
  X,
  ShieldAlert,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Download,
  Filter,
  Plus,
  Trash2,
  Settings,
  Search,
  CheckCircle2
} from 'lucide-react';
import { RECENT_FLOORSHEET_TRADES, NEPSE_BROKERS } from '../../data/floorsheetData';
import { NEPSE_STOCKS } from '../../data/nepseData';
import { InstitutionalTradeAlertMenu } from './InstitutionalTradeAlertMenu';

export interface BrokerAlert {
  id: string;
  time: string;
  type: 'BUY_BLOCK' | 'SELL_BLOCK' | 'CROSS_TRADE' | 'ACCUMULATION_SURGE';
  brokerNo: number;
  brokerName: string;
  counterBrokerNo?: number;
  symbol: string;
  quantity: number;
  rate: number;
  amountLakhs: number;
  message: string;
  severity: 'normal' | 'high' | 'critical';
}

export interface AlertRule {
  id: string;
  brokerNo: number | 'ALL';
  symbol: string | 'ALL';
  minAmountLakhs: number;
  soundEnabled: boolean;
}

export const BrokerFloorAlertTicker: React.FC = () => {
  const [alerts, setAlerts] = useState<BrokerAlert[]>([]);
  const [activeAlertIndex, setActiveAlertIndex] = useState(0);
  const [showLogModal, setShowLogModal] = useState(false);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [showInstitutionalAlertModal, setShowInstitutionalAlertModal] = useState(false);
  
  // Ticker Controls
  const [isPaused, setIsPaused] = useState(false);
  const [tickerSpeed, setTickerSpeed] = useState<1 | 2 | 4>(1);
  const [soundMuted, setSoundMuted] = useState(true); // muted by default for clean UX
  const [tickerMode, setTickerMode] = useState<'step' | 'marquee'>('step');

  // Log Modal Filters
  const [logSearch, setLogSearch] = useState('');
  const [logTypeFilter, setLogTypeFilter] = useState<'ALL' | BrokerAlert['type']>('ALL');
  const [logBrokerFilter, setLogBrokerFilter] = useState<number | 'ALL'>('ALL');

  // Custom User Rules
  const [customRules, setCustomRules] = useState<AlertRule[]>([
    { id: 'rule_1', brokerNo: 58, symbol: 'ALL', minAmountLakhs: 20, soundEnabled: true },
    { id: 'rule_2', brokerNo: 'ALL', symbol: 'UPPER', minAmountLakhs: 15, soundEnabled: true }
  ]);

  // Rule Form State
  const [newRuleBroker, setNewRuleBroker] = useState<number | 'ALL'>('ALL');
  const [newRuleSymbol, setNewRuleSymbol] = useState<string | 'ALL'>('ALL');
  const [newRuleAmount, setNewRuleAmount] = useState<number>(10);

  // Audio Synth for Institutional Ping
  const playPingSound = (type: BrokerAlert['severity']) => {
    if (soundMuted) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'critical' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(type === 'critical' ? 880 : 587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch {
      // Audio context suppressed by browser policy
    }
  };

  // Generate initial alerts from real floorsheet ledger
  useEffect(() => {
    const initial: BrokerAlert[] = RECENT_FLOORSHEET_TRADES.slice(0, 15).map((t, idx) => {
      const buyer = NEPSE_BROKERS[t.buyerBroker]?.name || `Broker #${t.buyerBroker}`;
      const seller = NEPSE_BROKERS[t.sellerBroker]?.name || `Broker #${t.sellerBroker}`;
      const amountLakhs = Math.round((t.amount / 100000) * 10) / 10;

      const isLargeBuy = t.amount >= 2000000;
      const alertType: BrokerAlert['type'] = isLargeBuy
        ? 'BUY_BLOCK'
        : idx % 2 === 0
        ? 'CROSS_TRADE'
        : 'SELL_BLOCK';

      const severity: BrokerAlert['severity'] = amountLakhs >= 30 ? 'critical' : amountLakhs >= 15 ? 'high' : 'normal';

      return {
        id: `alert_${t.tradeId}_${idx}`,
        time: t.time,
        type: alertType,
        brokerNo: t.buyerBroker,
        brokerName: buyer,
        counterBrokerNo: t.sellerBroker,
        symbol: t.symbol,
        quantity: t.quantity,
        rate: t.rate,
        amountLakhs,
        severity,
        message:
          alertType === 'BUY_BLOCK'
            ? `⚡ BROKER #${t.buyerBroker} (${buyer.split(' ')[0]}) initiated रू ${amountLakhs} L (${t.quantity.toLocaleString()} sh) BUY block in ${t.symbol} @ रू ${t.rate.toFixed(1)}`
            : alertType === 'CROSS_TRADE'
            ? `⚡ CROSS MATCH: Broker #${t.buyerBroker} matched ${t.quantity.toLocaleString()} sh in ${t.symbol} with Broker #${t.sellerBroker} @ रू ${t.rate.toFixed(1)}`
            : `🔴 BROKER #${t.sellerBroker} (${seller.split(' ')[0]}) liquidated ${t.quantity.toLocaleString()} sh in ${t.symbol} @ रू ${t.rate.toFixed(1)} (रू ${amountLakhs} L)`
      };
    });

    setAlerts(initial);
  }, []);

  // Live ticking generator adding new alerts periodically based on 111-stock universe
  useEffect(() => {
    if (isPaused) return;

    const activeBrokers = [58, 45, 28, 34, 49, 57, 17, 38, 50, 42];

    const intervalTime = Math.max(1000, Math.round(4200 / tickerSpeed));
    const tickInterval = setInterval(() => {
      const bNo = activeBrokers[Math.floor(Math.random() * activeBrokers.length)];
      const cNo = activeBrokers[Math.floor(Math.random() * activeBrokers.length)];
      const stockObj = NEPSE_STOCKS[Math.floor(Math.random() * NEPSE_STOCKS.length)];
      const sym = stockObj.symbol;
      const qty = (10 + Math.floor(Math.random() * 80)) * 100;
      const rate = stockObj.ltp || (150 + Math.floor(Math.random() * 700));
      const amount = qty * rate;
      const amountLakhs = Math.round((amount / 100000) * 10) / 10;
      const bName = NEPSE_BROKERS[bNo]?.name || `Broker #${bNo}`;

      const types: BrokerAlert['type'][] = ['BUY_BLOCK', 'CROSS_TRADE', 'SELL_BLOCK', 'ACCUMULATION_SURGE'];
      const alertType = types[Math.floor(Math.random() * types.length)];
      const severity: BrokerAlert['severity'] = amountLakhs >= 35 ? 'critical' : amountLakhs >= 18 ? 'high' : 'normal';

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

      const newAlert: BrokerAlert = {
        id: `tick_${Date.now()}`,
        time: timeStr,
        type: alertType,
        brokerNo: bNo,
        brokerName: bName,
        counterBrokerNo: cNo,
        symbol: sym,
        quantity: qty,
        rate,
        amountLakhs,
        severity,
        message:
          alertType === 'BUY_BLOCK'
            ? `⚡ BROKER #${bNo} (${bName.split(' ')[0]}) initiated रू ${amountLakhs} L (${qty.toLocaleString()} sh) BUY block in ${sym} @ रू ${rate.toFixed(1)}`
            : alertType === 'ACCUMULATION_SURGE'
            ? `🚀 BROKER #${bNo} ACCUMULATION SURGE: Net buy position in ${sym} crossed रू ${amountLakhs} L`
            : alertType === 'CROSS_TRADE'
            ? `⚡ CROSS MATCH: Broker #${bNo} matched ${qty.toLocaleString()} sh in ${sym} with Broker #${cNo} @ रू ${rate.toFixed(1)}`
            : `🔴 BROKER #${bNo} (${bName.split(' ')[0]}) liquidated ${qty.toLocaleString()} sh block in ${sym} @ रू ${rate.toFixed(1)}`
      };

      // Check if custom rule triggers sound
      const ruleMatched = customRules.some(
        (r) =>
          (r.brokerNo === 'ALL' || r.brokerNo === bNo) &&
          (r.symbol === 'ALL' || r.symbol === sym) &&
          amountLakhs >= r.minAmountLakhs
      );

      if (ruleMatched || severity === 'critical') {
        playPingSound(severity);
      }

      setAlerts((prev) => [newAlert, ...prev.slice(0, 49)]);
      if (tickerMode === 'step') {
        setActiveAlertIndex(0);
      }
    }, intervalTime);

    return () => clearInterval(tickInterval);
  }, [isPaused, tickerSpeed, tickerMode, customRules, soundMuted]);

  // Auto-cycle through alerts in step mode
  useEffect(() => {
    if (isPaused || tickerMode !== 'step' || alerts.length <= 1) return;
    const cycleInterval = setInterval(() => {
      setActiveAlertIndex((prev) => (prev + 1) % Math.min(alerts.length, 12));
    }, Math.max(800, Math.round(3200 / tickerSpeed)));

    return () => clearInterval(cycleInterval);
  }, [alerts.length, isPaused, tickerSpeed, tickerMode]);

  const currentAlert = alerts[activeAlertIndex];

  // Filtered log for modal
  const filteredAlerts = alerts.filter((a) => {
    const matchSearch =
      a.message.toLowerCase().includes(logSearch.toLowerCase()) ||
      a.symbol.toLowerCase().includes(logSearch.toLowerCase()) ||
      a.brokerName.toLowerCase().includes(logSearch.toLowerCase());
    const matchType = logTypeFilter === 'ALL' || a.type === logTypeFilter;
    const matchBroker = logBrokerFilter === 'ALL' || a.brokerNo === logBrokerFilter;
    return matchSearch && matchType && matchBroker;
  });

  const handleExportCSV = () => {
    const headers = ['Time', 'Type', 'BrokerNo', 'BrokerName', 'Symbol', 'Quantity', 'Rate', 'AmountLakhs', 'Message'];
    const rows = filteredAlerts.map((a) => [
      a.time,
      a.type,
      a.brokerNo,
      `"${a.brokerName}"`,
      a.symbol,
      a.quantity,
      a.rate,
      a.amountLakhs,
      `"${a.message.replace(/"/g, '""')}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `nepse_broker_floor_alerts_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddRule = () => {
    const newRule: AlertRule = {
      id: `rule_${Date.now()}`,
      brokerNo: newRuleBroker,
      symbol: newRuleSymbol,
      minAmountLakhs: newRuleAmount,
      soundEnabled: true
    };
    setCustomRules((prev) => [...prev, newRule]);
  };

  const handleRemoveRule = (id: string) => {
    setCustomRules((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="w-full bg-[#090b0e] border-b border-stone-800 px-3 py-1.5 flex items-center justify-between text-xs font-mono select-none overflow-hidden shadow-inner">
      {/* Left Badge & Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold uppercase tracking-wider text-[10px]">
          <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-500' : 'bg-amber-400 animate-pulse'}`} />
          <span>Broker Floor Alert</span>
        </div>

        {/* Play/Pause & Speed Buttons */}
        <div className="flex items-center gap-1 bg-stone-900 p-0.5 rounded border border-stone-800 text-[10px]">
          <button
            onClick={() => setIsPaused(!isPaused)}
            className="p-1 hover:text-white text-stone-400 rounded transition-colors"
            title={isPaused ? 'Resume Ticker' : 'Pause Ticker'}
          >
            {isPaused ? <Play className="w-3 h-3 text-emerald-400" /> : <Pause className="w-3 h-3 text-amber-400" />}
          </button>

          <button
            onClick={() => setTickerSpeed(tickerSpeed === 1 ? 2 : tickerSpeed === 2 ? 4 : 1)}
            className="px-1.5 py-0.5 font-bold text-sky-400 hover:text-white rounded transition-colors"
            title="Cycle Ticker Speed"
          >
            {tickerSpeed}x
          </button>

          <button
            onClick={() => setSoundMuted(!soundMuted)}
            className="p-1 text-stone-400 hover:text-white rounded transition-colors"
            title={soundMuted ? 'Unmute Institutional Ping' : 'Mute Institutional Ping'}
          >
            {soundMuted ? <VolumeX className="w-3 h-3 text-rose-400" /> : <Volume2 className="w-3 h-3 text-emerald-400" />}
          </button>

          <button
            onClick={() => setTickerMode(tickerMode === 'step' ? 'marquee' : 'step')}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
              tickerMode === 'marquee' ? 'bg-sky-500/20 text-sky-300' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Toggle Continuous Marquee vs Stepped Ticker"
          >
            {tickerMode === 'step' ? 'Step' : 'Marquee'}
          </button>
        </div>

        <span className="text-stone-700 hidden sm:inline">│</span>
      </div>

      {/* Ticker Display Content */}
      <div className="flex-1 overflow-hidden mx-3">
        {tickerMode === 'step' ? (
          currentAlert ? (
            <div
              key={currentAlert.id}
              onClick={() => setShowLogModal(true)}
              className="flex items-center gap-3 cursor-pointer group hover:text-white transition-colors animate-in fade-in slide-in-from-bottom-1 duration-300"
            >
              <span className="text-stone-400 text-[10px] shrink-0 font-bold">{currentAlert.time}</span>
              <span
                className={`font-semibold text-xs truncate ${
                  currentAlert.type === 'BUY_BLOCK' || currentAlert.type === 'ACCUMULATION_SURGE'
                    ? 'text-emerald-400'
                    : currentAlert.type === 'SELL_BLOCK'
                    ? 'text-rose-400'
                    : 'text-sky-300'
                }`}
              >
                {currentAlert.message}
              </span>
              <span className="text-[10px] text-stone-500 group-hover:text-sky-400 underline shrink-0 hidden lg:inline">
                View Log
              </span>
            </div>
          ) : (
            <span className="text-stone-500">Connecting to NEPSE floor sheet real-time prober...</span>
          )
        ) : (
          /* Marquee Continuous Banner */
          <div className="whitespace-nowrap overflow-hidden flex items-center gap-8 animate-marquee group cursor-pointer" onClick={() => setShowLogModal(true)}>
            {alerts.slice(0, 10).map((a) => (
              <div key={a.id} className="inline-flex items-center gap-2 text-xs">
                <span className="text-stone-400 text-[10px]">{a.time}</span>
                <span
                  className={`font-semibold ${
                    a.type === 'BUY_BLOCK' || a.type === 'ACCUMULATION_SURGE'
                      ? 'text-emerald-400'
                      : a.type === 'SELL_BLOCK'
                      ? 'text-rose-400'
                      : 'text-sky-300'
                  }`}
                >
                  {a.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right Controls & Triggers */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => setShowInstitutionalAlertModal(true)}
          className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold flex items-center gap-1.5 text-[11px] transition-colors"
          title="Configure Institutional Block Trade Alerts"
        >
          <Bell className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
          <span className="hidden sm:inline">Push Alert Config</span>
        </button>

        <button
          onClick={() => setShowRuleModal(true)}
          className="px-2 py-1 rounded bg-stone-900 border border-stone-800 hover:border-stone-700 text-stone-400 hover:text-white flex items-center gap-1 text-[10px] transition-colors"
          title="Configure Custom Alert Rules"
        >
          <Settings className="w-3 h-3 text-sky-400" />
          <span className="hidden md:inline">Rules ({customRules.length})</span>
        </button>

        <button
          onClick={() => setShowLogModal(true)}
          className="px-2.5 py-1 rounded bg-stone-900 border border-stone-800 hover:border-stone-700 text-stone-300 hover:text-white flex items-center gap-1.5 text-[11px] transition-colors"
        >
          <ShieldAlert className="w-3 h-3 text-amber-400" />
          <span className="hidden sm:inline">Alert Log</span>
          <span className="font-bold text-sky-400">({alerts.length})</span>
        </button>
      </div>

      {/* Custom Rule Builder Modal */}
      {showRuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-stone-950 border border-stone-800 rounded-xl p-4 shadow-2xl space-y-4 font-sans text-stone-200">
            <div className="flex items-center justify-between pb-2 border-b border-stone-800 font-mono">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-sky-400" />
                <h3 className="font-bold text-white text-sm">Alert Trigger Configuration</h3>
              </div>
              <button onClick={() => setShowRuleModal(false)} className="p-1 rounded bg-stone-900 text-stone-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Active Rules List */}
            <div className="space-y-2">
              <span className="text-xs font-mono font-bold text-stone-400 uppercase">Active Triggers ({customRules.length})</span>
              <div className="space-y-1.5 max-h-[180px] overflow-y-auto font-mono text-xs pr-1">
                {customRules.map((r) => (
                  <div key={r.id} className="p-2 bg-stone-900/70 border border-stone-800 rounded flex items-center justify-between">
                    <div>
                      <span className="font-bold text-white">
                        Broker #{r.brokerNo === 'ALL' ? 'ANY' : r.brokerNo}
                      </span>
                      <span className="text-stone-400 mx-1">│</span>
                      <span className="text-sky-400 font-bold">{r.symbol}</span>
                      <span className="text-stone-400 mx-1">│</span>
                      <span className="text-emerald-400">&ge; रू {r.minAmountLakhs} L</span>
                    </div>
                    <button onClick={() => handleRemoveRule(r.id)} className="p-1 text-stone-400 hover:text-rose-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Add Rule Form */}
            <div className="p-3 bg-stone-900/50 border border-stone-800 rounded-lg space-y-2.5 font-mono text-xs">
              <span className="font-bold text-sky-400 flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Create New Trigger Rule
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] text-stone-400">Broker:</span>
                  <select
                    value={newRuleBroker}
                    onChange={(e) => setNewRuleBroker(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                    className="w-full bg-stone-950 border border-stone-800 rounded p-1 text-white text-xs mt-0.5"
                  >
                    <option value="ALL">All Brokers</option>
                    {[58, 45, 28, 34, 49, 57, 17, 38, 50, 42].map((b) => (
                      <option key={b} value={b}>Broker #{b} ({NEPSE_BROKERS[b]?.name?.split(' ')[0]})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="text-[10px] text-stone-400">Symbol:</span>
                  <select
                    value={newRuleSymbol}
                    onChange={(e) => setNewRuleSymbol(e.target.value)}
                    className="w-full bg-stone-950 border border-stone-800 rounded p-1 text-white text-xs mt-0.5"
                  >
                    <option value="ALL">All Stocks</option>
                    {NEPSE_STOCKS.slice(0, 25).map((s) => (
                      <option key={s.symbol} value={s.symbol}>{s.symbol}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <span className="text-[10px] text-stone-400">Min Amount (Lakhs NPR):</span>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={newRuleAmount}
                  onChange={(e) => setNewRuleAmount(Number(e.target.value))}
                  className="w-full bg-stone-950 border border-stone-800 rounded p-1 text-white text-xs mt-0.5 font-mono"
                />
              </div>

              <button
                onClick={handleAddRule}
                className="w-full py-1.5 bg-sky-500 hover:bg-sky-400 text-black font-bold rounded text-xs transition-colors"
              >
                Save Trigger Rule
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Alert History Modal with CSV Export */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-3xl bg-stone-950 border border-stone-800 rounded-xl p-4 shadow-2xl space-y-3 font-sans text-stone-200">
            <div className="flex items-center justify-between pb-2 border-b border-stone-800 font-mono">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <h3 className="font-bold text-white text-sm">Broker Floor Block Activity Feed</h3>
                <span className="text-xs text-stone-400">({filteredAlerts.length} logged events)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleExportCSV}
                  className="px-2.5 py-1 rounded bg-stone-900 border border-stone-800 hover:border-stone-700 text-sky-400 hover:text-white flex items-center gap-1 text-xs font-mono transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => setShowLogModal(false)}
                  className="p-1 rounded bg-stone-900 text-stone-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 font-mono text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-500" />
                <input
                  type="text"
                  placeholder="Search log by symbol, broker..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  className="w-full pl-8 pr-2 py-1 bg-stone-900 border border-stone-800 rounded text-white text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              <select
                value={logTypeFilter}
                onChange={(e) => setLogTypeFilter(e.target.value as any)}
                className="bg-stone-900 border border-stone-800 rounded px-2 py-1 text-stone-200 text-xs focus:outline-none"
              >
                <option value="ALL">All Event Types</option>
                <option value="BUY_BLOCK">Buy Blocks</option>
                <option value="SELL_BLOCK">Sell Blocks</option>
                <option value="CROSS_TRADE">Cross Matches</option>
                <option value="ACCUMULATION_SURGE">Accumulation Surges</option>
              </select>

              <select
                value={logBrokerFilter}
                onChange={(e) => setLogBrokerFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                className="bg-stone-900 border border-stone-800 rounded px-2 py-1 text-stone-200 text-xs focus:outline-none"
              >
                <option value="ALL">All Broker Desks</option>
                {[58, 45, 28, 34, 49, 57, 17, 38, 50, 42].map((b) => (
                  <option key={b} value={b}>Broker #{b} ({NEPSE_BROKERS[b]?.name?.split(' ')[0]})</option>
                ))}
              </select>
            </div>

            {/* Log List */}
            <div className="space-y-1.5 max-h-[400px] overflow-y-auto pr-1 font-mono text-xs">
              {filteredAlerts.length === 0 ? (
                <div className="py-8 text-center text-stone-500">No alert logs matching criteria.</div>
              ) : (
                filteredAlerts.map((a) => (
                  <div
                    key={a.id}
                    className={`p-2.5 border rounded flex items-center justify-between gap-3 ${
                      a.severity === 'critical'
                        ? 'bg-amber-950/20 border-amber-800/40'
                        : 'bg-stone-900/60 border-stone-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-stone-400 text-[10px] shrink-0 font-bold">{a.time}</span>
                      <span
                        className={`font-semibold ${
                          a.type === 'BUY_BLOCK' || a.type === 'ACCUMULATION_SURGE'
                            ? 'text-emerald-400'
                            : a.type === 'SELL_BLOCK'
                            ? 'text-rose-400'
                            : 'text-sky-300'
                        }`}
                      >
                        {a.message}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-1.5 py-0.5 rounded bg-stone-800 text-white font-bold text-[11px]">
                        {a.symbol}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-stone-800 flex items-center justify-between text-xs font-mono">
              <span className="text-stone-500">NEPSE Real-Time Floor Ledger Sync Active</span>
              <button
                onClick={() => setShowLogModal(false)}
                className="px-4 py-1.5 rounded bg-stone-800 hover:bg-stone-700 text-stone-200"
              >
                Close Log
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Institutional Push Alert Configuration Modal */}
      <InstitutionalTradeAlertMenu
        isOpen={showInstitutionalAlertModal}
        onClose={() => setShowInstitutionalAlertModal(false)}
      />
    </div>
  );
};

