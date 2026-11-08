import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  AlertOctagon,
  Calendar,
  Clock,
  Layers,
  ChevronRight,
  TrendingDown,
  Info,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { NepseStock } from '../../data/nepseData';
import {
  getRegulatoryOverview,
  BankPrudentialMetric,
  PromoterLockInItem,
  CorporateActionDilution
} from '../../services/regulatoryRadarService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  stocks: NepseStock[];
  onSelectStock: (symbol: string) => void;
}

export const RegulatoryRadarModal: React.FC<Props> = ({
  isOpen,
  onClose,
  stocks,
  onSelectStock,
}) => {
  const [activeTab, setActiveTab] = useState<'prudential' | 'lockin' | 'dilution'>('prudential');
  const overview = getRegulatoryOverview(stocks);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-6xl max-h-[92vh] bg-stone-900 border border-stone-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-stone-100 font-sans">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-800 flex items-center justify-between bg-stone-950/60">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold font-display uppercase tracking-wider text-white">
                  Automated Regulatory & Governance Compliance Radar
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/30 text-purple-300">
                  NRB PRUDENTIAL · SEBON FILINGS
                </span>
              </div>
              <p className="text-xs text-stone-400 font-mono">
                Commercial bank capital adequacy (CAR/NPL), 3-year promoter lock-in expiries, and rights dilution pipeline
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-850 text-xs font-mono">
              <span className="text-stone-400">Regulatory Alerts:</span>
              <span className="font-bold text-rose-400 tabular-nums">{overview.totalAlerts}</span>
              <span className="text-stone-700">|</span>
              <span className="text-stone-400">Active Lock-ins (&lt;60d):</span>
              <span className="font-bold text-amber-400 tabular-nums">{overview.criticalLockins}</span>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-stone-400 hover:text-white hover:bg-stone-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-nav Tabs */}
        <div className="px-5 py-2.5 border-b border-stone-800/80 bg-stone-900/90 flex items-center gap-2 text-xs font-mono">
          <button
            onClick={() => setActiveTab('prudential')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border ${
              activeTab === 'prudential'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>NRB Banking Prudential Metrics ({overview.prudentials.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('lockin')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border ${
              activeTab === 'lockin'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>3-Year Promoter Lock-In Radar ({overview.lockIns.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('dilution')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border ${
              activeTab === 'dilution'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Corporate Action & Rights Dilution ({overview.corporateActions.length})</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: BANK PRUDENTIAL MONITOR */}
          {activeTab === 'prudential' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-stone-950/70 border border-stone-800 text-xs font-mono flex items-center justify-between text-stone-400">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-purple-400" />
                  <span>NRB Regulatory Minimums: CAR &ge; 11.0% · Tier-1 &ge; 8.5% · NPL &le; 5.0% · CD Ratio &le; 90.0%</span>
                </div>
                <span className="text-[11px] text-stone-500">Source: Q4/Q1 Audited NRB Unified Filings</span>
              </div>

              <div className="overflow-x-auto border border-stone-800/80 rounded-xl bg-stone-950/50">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-stone-950/90 border-b border-stone-800 text-[11px] text-stone-400 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Bank Ticker</th>
                      <th className="py-2.5 px-3 text-right">CAR Ratio</th>
                      <th className="py-2.5 px-3 text-right">Tier 1 Capital</th>
                      <th className="py-2.5 px-3 text-right">NPL Ratio</th>
                      <th className="py-2.5 px-3 text-right">LLP Coverage</th>
                      <th className="py-2.5 px-3 text-right">CD Ratio</th>
                      <th className="py-2.5 px-3 text-center">Compliance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-850">
                    {overview.prudentials.map((b) => {
                      const isAlert = b.complianceStatus === 'REGULATORY_ALERT';
                      const isWatch = b.complianceStatus === 'WATCHLIST_SURVEILLANCE';
                      return (
                        <tr key={b.symbol} className="hover:bg-stone-850/50 transition-colors">
                          <td className="py-3 px-3">
                            <button
                              onClick={() => {
                                onSelectStock(b.symbol);
                                onClose();
                              }}
                              className="text-left font-bold text-sky-400 hover:underline flex items-center gap-1.5"
                            >
                              <span>{b.symbol}</span>
                              <span className="text-stone-400 text-[11px] font-normal hidden sm:inline">({b.name})</span>
                            </button>
                            {b.actionRequired && (
                              <div className="text-[10px] text-amber-300 mt-0.5 max-w-sm">{b.actionRequired}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            <span
                              className={`font-bold ${
                                b.carRatioPercent < 11.5 ? 'text-amber-400' : 'text-emerald-400'
                              }`}
                            >
                              {b.carRatioPercent.toFixed(2)}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            <span
                              className={`font-bold ${
                                b.tier1CapitalPercent < 8.8 ? 'text-rose-400' : 'text-stone-200'
                              }`}
                            >
                              {b.tier1CapitalPercent.toFixed(2)}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            <span
                              className={`font-bold ${
                                b.nplRatioPercent >= 4.5 ? 'text-rose-400' : b.nplRatioPercent >= 3.0 ? 'text-amber-400' : 'text-emerald-400'
                              }`}
                            >
                              {b.nplRatioPercent.toFixed(2)}%
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-stone-300">
                            {b.loanLossProvisionCoverage.toFixed(1)}%
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums text-stone-300">
                            {b.creditToDepositRatio.toFixed(1)}%
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                                isAlert
                                  ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                  : isWatch
                                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              }`}
                            >
                              {isAlert ? (
                                <AlertTriangle className="w-3 h-3" />
                              ) : isWatch ? (
                                <AlertOctagon className="w-3 h-3" />
                              ) : (
                                <CheckCircle2 className="w-3 h-3" />
                              )}
                              {b.complianceStatus.replace('_', ' ')}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: PROMOTER LOCK-IN RADAR */}
          {activeTab === 'lockin' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-stone-950/70 border border-stone-800 text-xs font-mono text-stone-400">
                <span className="text-amber-300 font-bold">SEBON 3-Year Statutory Rule:</span> Promoter equity in hydropower and insurance is locked for 3 years post-commercial operation/IPO. Expiry triggers sudden secondary float expansion and institutional price volatility.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {overview.lockIns.map((l) => {
                  const isCritical = l.dilutionRiskLevel === 'CRITICAL_FLOOD';
                  const isHigh = l.dilutionRiskLevel === 'HIGH_DILUTION';
                  const isExpired = l.daysRemaining <= 0;

                  return (
                    <div
                      key={l.symbol}
                      className="p-4 rounded-xl bg-stone-950/80 border border-stone-800 hover:border-stone-700 transition-all flex flex-col justify-between gap-3 text-xs font-mono"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <button
                            onClick={() => {
                              onSelectStock(l.symbol);
                              onClose();
                            }}
                            className="font-bold text-sm text-sky-400 hover:underline"
                          >
                            {l.symbol} · {l.name}
                          </button>
                          <div className="text-[10px] text-stone-400">{l.sector}</div>
                        </div>

                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                            isCritical
                              ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              : isHigh
                              ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                              : 'bg-stone-800 text-stone-300 border-stone-700'
                          }`}
                        >
                          {l.dilutionRiskLevel.replace('_', ' ')}
                        </span>
                      </div>

                      {/* Expiration Countdown & Figures */}
                      <div className="grid grid-cols-2 gap-2 py-2 border-y border-stone-850">
                        <div>
                          <div className="text-[10px] text-stone-400 uppercase">Lock-In Expiry</div>
                          <div className="font-bold text-white tabular-nums">{l.lockInExpiryDate}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-stone-400 uppercase">Status</div>
                          <div
                            className={`font-bold tabular-nums ${
                              isExpired
                                ? 'text-emerald-400'
                                : l.daysRemaining <= 45
                                ? 'text-rose-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {isExpired ? 'UNLOCKED / FLOATING' : `In ${l.daysRemaining} Days`}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-stone-400 uppercase">Locked Promoter Shares</div>
                          <div className="font-bold text-stone-200 tabular-nums">
                            {l.lockedSharesCount > 0 ? `${(l.lockedSharesCount / 10000000).toFixed(2)} Cr` : '0'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-stone-400 uppercase">Potential Float Increase</div>
                          <div className="font-bold text-rose-400 tabular-nums">
                            +{l.floatIncreasePercent.toFixed(1)}%
                          </div>
                        </div>
                      </div>

                      {/* Impact note */}
                      <p className="text-[11px] text-stone-300 leading-relaxed bg-stone-900/60 p-2.5 rounded border border-stone-850">
                        {l.institutionalImpactAnalysis}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: CORPORATE ACTION DILUTION */}
          {activeTab === 'dilution' && (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-stone-800/80 rounded-xl bg-stone-950/50">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-stone-950/90 border-b border-stone-800 text-[11px] text-stone-400 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Company</th>
                      <th className="py-2.5 px-3">Action Type</th>
                      <th className="py-2.5 px-3">Ratio / Dividend</th>
                      <th className="py-2.5 px-3">Record Date</th>
                      <th className="py-2.5 px-3 text-right">LTP (NPR)</th>
                      <th className="py-2.5 px-3 text-right">Theoretical Ex-Price</th>
                      <th className="py-2.5 px-3 text-right">EPS Dilution</th>
                      <th className="py-2.5 px-3 text-center">SEBON Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-850">
                    {overview.corporateActions.map((c) => (
                      <tr key={c.symbol} className="hover:bg-stone-850/50 transition-colors">
                        <td className="py-3 px-3 font-bold text-white">
                          <button
                            onClick={() => {
                              onSelectStock(c.symbol);
                              onClose();
                            }}
                            className="text-sky-400 hover:underline"
                          >
                            {c.symbol}
                          </button>
                        </td>
                        <td className="py-3 px-3 text-stone-300">{c.actionType.replace('_', ' ')}</td>
                        <td className="py-3 px-3 font-semibold text-amber-300">{c.ratioOrPercent}</td>
                        <td className="py-3 px-3 text-stone-400">{c.recordDate}</td>
                        <td className="py-3 px-3 text-right tabular-nums text-stone-200">रू {c.currentPrice.toFixed(1)}</td>
                        <td className="py-3 px-3 text-right tabular-nums font-bold text-emerald-400">
                          रू {c.theoreticalExPrice.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-rose-400">
                          {c.projectedEpsDilutionPercent}%
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-stone-800 text-stone-300 border border-stone-700">
                            {c.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
