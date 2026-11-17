import React, { useState, useMemo } from 'react';
import {
  X,
  ShieldCheck,
  AlertOctagon,
  Layers,
  Info,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Landmark,
  FileText
} from 'lucide-react';
import { useEscapeToClose } from '../../hooks/useOverlayDismiss';
import { NepseStock } from '../../data/nepseData';
import { useMacroRegulatory } from '../../services/marketDataService';
import { getRegulatoryOverview } from '../../services/regulatoryRadarService';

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
  onSelectStock
}) => {
  const macroRegulatory = useMacroRegulatory();
  const [activeTab, setActiveTab] = useState<'issuers' | 'nrb' | 'disclosures'>('issuers');

  useEscapeToClose(isOpen, onClose);

  const overview = useMemo(
    () => getRegulatoryOverview(stocks, macroRegulatory),
    [stocks, macroRegulatory]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-stone-950/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl max-h-[92vh] bg-stone-900 border border-stone-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-stone-100 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 sticky top-0 z-10 px-5 py-4 border-b border-stone-800 flex items-center justify-between bg-stone-950/95 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold font-display uppercase tracking-wider text-white">
                  Regulatory, NRB Policy &amp; Governance Radar
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-purple-500/10 border border-purple-500/30 text-purple-300">
                  NRB API · SEBON · NEPSE DISCLOSURES
                </span>
              </div>
              <p className="text-xs text-stone-400 font-mono">
                Banking solvency &amp; valuation multiples, live Nepal Rastra Bank policy documents &amp; FX rates, and corporate notices
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-lg bg-stone-950 border border-stone-800 text-xs font-mono">
              <span className="text-stone-400">Valuation/EPS Alerts:</span>
              <span className="font-bold text-rose-400 tabular-nums">{overview.totalAlerts}</span>
              <span className="text-stone-700">|</span>
              <span className="text-stone-400">Official Filings:</span>
              <span className="font-bold text-purple-300 tabular-nums">{overview.totalFilings}</span>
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
        <div className="px-5 py-2.5 border-b border-stone-800/80 bg-stone-900/90 flex flex-wrap items-center gap-2 text-xs font-mono">
          <button
            onClick={() => setActiveTab('issuers')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              activeTab === 'issuers'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>BFIs Fundamentals &amp; Multiples ({overview.issuerMetrics.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('nrb')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              activeTab === 'nrb'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>NRB Circulars &amp; Forex ({overview.nrbDocuments.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('disclosures')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              activeTab === 'disclosures'
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/40 font-semibold'
                : 'bg-stone-950/60 text-stone-400 hover:text-stone-200 border-stone-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Disclosures &amp; Primary Pipeline ({overview.disclosures.length})</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: REAL BFI ISSUER COMPLIANCE & FUNDAMENTALS */}
          {activeTab === 'issuers' && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-stone-950/70 border border-stone-800 text-xs font-mono flex flex-wrap items-center justify-between gap-2 text-stone-400">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-purple-400 shrink-0" />
                  <span>Derived directly from synced audited quarterly EPS, Book Value per share, P/E, and P/B ratios across BFIs.</span>
                </div>
                <span className="text-[11px] text-stone-500">Top 20 Banks &amp; Finance Issuers by Market Cap</span>
              </div>

              <div className="overflow-x-auto border border-stone-800/80 rounded-xl bg-stone-950/50">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-stone-950/90 border-b border-stone-800 text-[11px] text-stone-400 uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3">Issuer</th>
                      <th className="py-2.5 px-3">Sector</th>
                      <th className="py-2.5 px-3 text-right">LTP (रू)</th>
                      <th className="py-2.5 px-3 text-right">EPS (रू)</th>
                      <th className="py-2.5 px-3 text-right">Book Value</th>
                      <th className="py-2.5 px-3 text-right">P/E</th>
                      <th className="py-2.5 px-3 text-right">P/B</th>
                      <th className="py-2.5 px-3 text-center">Health Screening</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-800/70">
                    {overview.issuerMetrics.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-stone-400">
                          No BFI issuer fundamentals loaded yet.
                        </td>
                      </tr>
                    ) : (
                      overview.issuerMetrics.map((b) => {
                        const isNegative = b.status === 'NEGATIVE_EARNINGS';
                        const isWatch = b.status === 'WATCHLIST';
                        return (
                          <tr key={b.symbol} className="hover:bg-stone-800/40 transition-colors">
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
                              <div className="text-[10px] text-stone-400 mt-0.5 max-w-md">{b.notes}</div>
                            </td>
                            <td className="py-3 px-3 text-stone-400 whitespace-nowrap">{b.sector}</td>
                            <td className="py-3 px-3 text-right tabular-nums text-white font-bold">
                              {b.ltp.toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums">
                              <span className={`font-bold ${b.eps < 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                                {b.eps.toFixed(2)}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-stone-300">
                              रू {b.bookValue.toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-stone-300">
                              {b.peRatio > 0 ? `${b.peRatio.toFixed(1)}x` : '—'}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-stone-300">
                              {b.priceToBook > 0 ? `${b.priceToBook.toFixed(2)}x` : '—'}
                            </td>
                            <td className="py-3 px-3 text-center whitespace-nowrap">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                                  isNegative
                                    ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                                    : isWatch
                                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                    : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                }`}
                              >
                                {isNegative ? (
                                  <AlertTriangle className="w-3 h-3" />
                                ) : isWatch ? (
                                  <AlertOctagon className="w-3 h-3" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3" />
                                )}
                                {b.status.replace('_', ' ')}
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: NRB MONETARY POLICY DOCUMENTS & LIVE FX RATES */}
          {activeTab === 'nrb' && (
            <div className="space-y-5">
              {/* Live NRB Forex Board */}
              {overview.forexRates.length > 0 && (
                <div className="p-4 rounded-xl bg-stone-950/70 border border-stone-800 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-emerald-300 uppercase">
                      Nepal Rastra Bank Official Reference Exchange Rates
                    </span>
                    <span className="text-stone-400">Published: {overview.forexDate || 'Latest'}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-xs font-mono">
                    {overview.forexRates.slice(0, 10).map((fx) => (
                      <div key={fx.iso3} className="p-2.5 rounded-lg bg-stone-900 border border-stone-800 tabular-nums">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-white">{fx.iso3}</span>
                          <span className="text-[10px] text-stone-400">Unit {fx.unit}</span>
                        </div>
                        <div className="text-[11px] text-emerald-400 font-bold mt-1">
                          Buy {fx.buy} / Sell {fx.sell}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* NRB Documents */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {overview.nrbDocuments.length === 0 ? (
                  <div className="col-span-full py-10 text-center text-stone-400 text-xs font-mono">
                    No NRB policy circulars synced yet. Click Sync in the header to fetch nrb.org.np publications.
                  </div>
                ) : (
                  overview.nrbDocuments.map((doc, idx) => (
                    <div
                      key={`${doc.title}-${idx}`}
                      className="p-3.5 rounded-xl bg-stone-950/80 border border-stone-800 flex items-start justify-between gap-3 text-xs font-mono"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 text-[10px] font-bold">
                            {doc.category}
                          </span>
                          <span className="text-[10px] text-stone-400">{doc.date}</span>
                        </div>
                        <h4 className="font-sans font-bold text-white text-xs leading-snug">{doc.title}</h4>
                        <div className="text-[10px] text-stone-500">
                          {doc.department} • {doc.fileType} {doc.fileSize ? `(${doc.fileSize})` : ''}
                        </div>
                      </div>
                      {doc.fileUrl && (
                        <a
                          href={doc.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1.5 rounded bg-stone-900 border border-stone-700 hover:border-purple-400 text-purple-300 hover:text-white flex items-center gap-1 shrink-0 text-[11px]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Open</span>
                        </a>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DISCLOSURES, IPO PIPELINE & OFFICIAL PORTALS */}
          {activeTab === 'disclosures' && (
            <div className="space-y-5">
              {/* Institutional Regulatory Portals */}
              {overview.institutionalPortals.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {overview.institutionalPortals.map((p) => (
                    <a
                      key={p.url}
                      href={p.url}
                      target="_blank"
                      rel="noreferrer"
                      className="p-3 rounded-xl bg-stone-950/80 border border-stone-800 hover:border-sky-500/50 transition-colors flex flex-col justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono">
                        <span className="font-bold text-sky-400">{p.institution}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
                      </div>
                      <div className="font-semibold text-white">{p.title}</div>
                      <div className="text-[11px] text-stone-400">{p.description}</div>
                    </a>
                  ))}
                </div>
              )}

              {/* Upcoming IPO / Rights Pipeline */}
              {overview.upcomingIpos.length > 0 && (
                <div className="p-4 rounded-xl bg-stone-950/70 border border-stone-800 space-y-2 font-mono text-xs">
                  <h3 className="font-bold text-amber-300 uppercase tracking-wider">SEBON Primary Issue / IPO Pipeline</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {overview.upcomingIpos.slice(0, 8).map((ipo: any, idx: number) => (
                      <div key={idx} className="p-2.5 rounded bg-stone-900 border border-stone-800 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-white font-sans">{ipo.companyName || ipo.symbol || 'Offering'}</div>
                          <div className="text-[10px] text-stone-400">{ipo.issueManager || 'Merchant Bank'}</div>
                        </div>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {ipo.status || 'Pipeline'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Disclosed Notices Table */}
              <div className="space-y-2">
                {overview.disclosures.map((d) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-xl bg-stone-950/70 border border-stone-800 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 font-mono">
                        {d.symbol && (
                          <button
                            onClick={() => {
                              onSelectStock(d.symbol);
                              onClose();
                            }}
                            className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-bold border border-sky-500/30"
                          >
                            {d.symbol}
                          </button>
                        )}
                        <span className="text-stone-400">{d.source}</span>
                        <span className="text-stone-500">• {d.publishedAt}</span>
                      </div>
                      <div className="font-semibold text-white">{d.title}</div>
                      {d.body && <p className="text-stone-400 text-[11px]">{d.body}</p>}
                    </div>
                    {d.documentUrl && (
                      <a
                        href={d.documentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1.5 rounded bg-stone-900 text-sky-400 hover:text-white border border-stone-800 shrink-0"
                        title="Open Official Document"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
