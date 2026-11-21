import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { MarketSnapshotEngine } from './marketSnapshotEngine.ts';
import { nepseRealDataService } from './nepseRealDataService.ts';
import type {
  AgmVideoSummary,
  CorporatePersonProfile,
  CorporatePublication,
  InterlockingCompanyLink,
  PersonRoleCategory,
  PublicationKind,
  VettedClaimCheck,
  VettedVideoBriefing,
  VettingVerdict
} from '../../src/types/researchAndStrategy.ts';

const CACHE_DIR = path.join(process.cwd(), 'server', 'cache');
const MEDIA_FEED_CACHE_PATH = path.join(CACHE_DIR, 'vetted_media_feed_v1.json');
const TICKER_INTEL_CACHE_PATH = path.join(CACHE_DIR, 'ticker_intelligence_v1.json');

const MARKET_MEDIA_TTL_MS = 2 * 60 * 60 * 1000;
const TICKER_INTEL_TTL_MS = 24 * 60 * 60 * 1000;

export interface TickerIntelligenceBundle {
  symbol: string;
  companyName: string;
  researchedAt: string;
  isWebGrounded: boolean;
  agmBriefings: AgmVideoSummary[];
  vettedVideos: VettedVideoBriefing[];
  publications: CorporatePublication[];
  keyPeople: CorporatePersonProfile[];
}

interface TickerIntelStore {
  bundles: Record<string, TickerIntelligenceBundle>;
}

interface MarketMediaFeedStore {
  researchedAt: string | null;
  isWebGrounded: boolean;
  agmBriefings: AgmVideoSummary[];
  vettedVideos: VettedVideoBriefing[];
  publications: CorporatePublication[];
}

function ensureCacheDir(): void {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, payload: unknown): void {
  ensureCacheDir();
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8');
}

export function scrubOutboundUrls(text: string): string {
  return String(text || '')
    .replace(/https?:\/\/[^\s)>\]]+/gi, '')
    .replace(/\bwww\.[^\s)>\]]+/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function parseJsonFromGeminiText(rawText: string): any | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function extractYouTubeVideoId(raw: unknown): string | null {
  const str = String(raw || '').trim();
  if (!str) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str;
  const match = str.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
  );
  return match?.[1] || null;
}

interface OEmbedCheckResult {
  videoId: string;
  exists: boolean;
  embedAllowed: boolean;
  title?: string;
  authorName?: string;
}

const oEmbedCache = new Map<string, OEmbedCheckResult>();

async function verifyYouTubeOEmbed(videoId: string): Promise<OEmbedCheckResult> {
  const cached = oEmbedCache.get(videoId);
  if (cached) return cached;

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(oembedUrl, {
      signal: AbortSignal.timeout(3500)
    });
    if (res.ok) {
      const data = (await res.json()) as { title?: string; author_name?: string };
      const out: OEmbedCheckResult = {
        videoId,
        exists: true,
        embedAllowed: true,
        title: data?.title ? scrubOutboundUrls(data.title) : undefined,
        authorName: data?.author_name ? scrubOutboundUrls(data.author_name) : undefined
      };
      oEmbedCache.set(videoId, out);
      return out;
    }
    const restricted = res.status === 401 || res.status === 403;
    const out: OEmbedCheckResult = {
      videoId,
      exists: restricted,
      embedAllowed: false
    };
    oEmbedCache.set(videoId, out);
    return out;
  } catch {
    return {
      videoId,
      exists: false,
      embedAllowed: false
    };
  }
}

interface GroundedYouTubeChunk {
  videoId: string;
  title: string;
}

function extractGroundedYouTubeChunks(response: any): GroundedYouTubeChunk[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const results: GroundedYouTubeChunk[] = [];
  const seen = new Set<string>();
  for (const chunk of chunks) {
    const uri = String(chunk?.web?.uri || '');
    const title = scrubOutboundUrls(String(chunk?.web?.title || ''));
    const videoId = extractYouTubeVideoId(uri);
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      results.push({ videoId, title });
    }
  }
  return results;
}

const ESTABLISHED_MEDIA_CHANNELS = [
  'sharesansar',
  'merolagani',
  'nepsealpha',
  'bizmandu',
  'clickmandu',
  'arthasarokar',
  'arthapath',
  'kantipur',
  'nepal television',
  'ntv',
  'ap1',
  'avenues',
  'merostock',
  'lagani',
  'capital nepal',
  'bizpati',
  'corporatenepal'
];

const OFFICIAL_CHANNEL_KEYWORDS = [
  'nepse',
  'nepal stock exchange',
  'sebon',
  'nepal rastra bank',
  'nrb',
  'official',
  'bank ltd',
  'bank limited',
  'hydropower',
  'cement'
];

function classifyChannelTier(
  channelName: string
): 'Official / Exchange' | 'Established Financial Media' | 'Independent Analyst' {
  const lower = channelName.toLowerCase();
  if (OFFICIAL_CHANNEL_KEYWORDS.some((k) => lower.includes(k))) {
    return 'Official / Exchange';
  }
  if (ESTABLISHED_MEDIA_CHANNELS.some((k) => lower.includes(k))) {
    return 'Established Financial Media';
  }
  return 'Independent Analyst';
}

function computeVettingOutcome(params: {
  channelTier: 'Official / Exchange' | 'Established Financial Media' | 'Independent Analyst';
  isEmbedVerified: boolean;
  isGroundedMatch: boolean;
  claimChecks: VettedClaimCheck[];
  corroboratingNotices: string[];
}): { trustScore: number; verdict: VettingVerdict } {
  let score =
    params.channelTier === 'Official / Exchange'
      ? 42
      : params.channelTier === 'Established Financial Media'
      ? 33
      : 20;

  if (params.isEmbedVerified) score += 16;
  if (params.isGroundedMatch) score += 8;
  if (params.corroboratingNotices.length > 0) {
    score += Math.min(12, params.corroboratingNotices.length * 4);
  }

  const total = params.claimChecks.length;
  const corroborated = params.claimChecks.filter((c) => c.status === 'CORROBORATED').length;
  const contradicted = params.claimChecks.filter((c) => c.status === 'CONTRADICTED').length;

  if (total > 0) {
    score += Math.round((corroborated / total) * 26);
    score -= contradicted * 28;
  } else {
    score -= 6;
  }

  const trustScore = Math.max(12, Math.min(98, score));

  let verdict: VettingVerdict;
  if (contradicted >= 2 || trustScore < 40) {
    verdict = 'UNVERIFIED_RUMOR';
  } else if (contradicted === 1 || trustScore < 60) {
    verdict = 'NEEDS_CAUTION';
  } else if (trustScore >= 80 && corroborated > 0) {
    verdict = 'VERIFIED';
  } else {
    verdict = 'PARTIALLY_CORROBORATED';
  }

  return { trustScore, verdict };
}

function normalizePublicationKind(raw: string): PublicationKind {
  const up = String(raw || '').toUpperCase();
  if (up.includes('NEWSLETTER') || up.includes('LETTER') || up.includes('BRIEF')) return 'NEWSLETTER';
  if (up.includes('AGM')) return 'AGM_CALL';
  if (up.includes('CIRCULAR') || up.includes('NRB') || up.includes('SEBON') || up.includes('POLICY')) {
    return 'REGULATORY_CIRCULAR';
  }
  return 'OFFICIAL_NOTICE';
}

function normalizePersonCategory(raw: string, roleTitle: string): PersonRoleCategory {
  const combined = `${raw} ${roleTitle}`.toUpperCase();
  if (combined.includes('PROMOTER') || combined.includes('SHAREHOLDER') || combined.includes('FOUNDER')) {
    return 'PROMOTER';
  }
  if (
    combined.includes('CEO') ||
    combined.includes('CHIEF') ||
    combined.includes('MANAGING DIRECTOR') ||
    combined.includes('SECRETARY') ||
    combined.includes('CFO') ||
    combined.includes('EXECUTIVE')
  ) {
    return 'EXECUTIVE';
  }
  return 'BOARD';
}

export function buildSyncedOfficialPublications(params: {
  symbol?: string;
  stock?: any;
  detail?: any;
  macro: any;
}): CorporatePublication[] {
  const sym = params.symbol ? params.symbol.toUpperCase() : '';
  const pubs: CorporatePublication[] = [];

  const disclosures = sym
    ? [
        ...(params.detail?.disclosures || []),
        ...(params.macro?.disclosures || []).filter(
          (d: any) => String(d.symbol || '').toUpperCase() === sym
        )
      ]
    : params.macro?.disclosures || [];

  disclosures.slice(0, sym ? 8 : 14).forEach((d: any, idx: number) => {
    const ticker = String(d.symbol || sym || 'NEPSE').toUpperCase();
    const isAgm =
      String(d.title || '').toLowerCase().includes('agm') ||
      String(d.category || '').toUpperCase().includes('AGM');
    pubs.push({
      id: `pub_disc_${ticker}_${idx}_${String(d.id || idx).replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      kind: isAgm ? 'AGM_CALL' : 'OFFICIAL_NOTICE',
      issuerOrOutlet: scrubOutboundUrls(String(d.source || 'NEPSE Corporate Registry')),
      publishedAt: String(d.publishedAt || params.macro?.asOfDate || new Date().toISOString().slice(0, 10)),
      referenceCode: `NEPSE-${ticker}-${String(idx + 1).padStart(2, '0')}`,
      title: scrubOutboundUrls(String(d.title || `${ticker} Corporate Disclosure`)),
      summary: scrubOutboundUrls(
        String(d.body || `Official NEPSE exchange disclosure filed for ${ticker}.`)
      ),
      bulletPoints: [
        `Filing Type: ${scrubOutboundUrls(String(d.category || 'Issuer Notice'))}`,
        `Security Scope: ${ticker}`,
        `Published: ${String(d.publishedAt || params.macro?.asOfDate || 'Synced Session')}`
      ],
      fullTextParagraphs: [
        scrubOutboundUrls(
          String(
            d.body ||
              `${ticker} submitted an official corporate notice on the Nepal Stock Exchange disclosure portal.`
          )
        ),
        params.stock
          ? `Session Snapshot: ${params.stock.name} (${ticker}) trades at रू ${Number(params.stock.ltp || 0).toFixed(1)} with market cap रू ${Number(params.stock.marketCapCrores || 0).toFixed(1)} Cr.`
          : 'Maintained inside the synchronized NEPSE issuer compliance and disclosure archive.'
      ],
      symbols: ticker !== 'NEPSE' ? [ticker] : []
    });
  });

  if (sym && Array.isArray(params.detail?.corporateActions)) {
    params.detail.corporateActions.slice(0, 3).forEach((act: any, idx: number) => {
      pubs.push({
        id: `pub_agm_div_${sym}_${idx}`,
        kind: 'AGM_CALL',
        issuerOrOutlet: `${sym} Board / NEPSE Registry`,
        publishedAt: String(act.bookClosureDate || act.fiscalYear || 'Annual'),
        referenceCode: `AGM-${sym}-${String(act.fiscalYear || idx).replace(/[^a-zA-Z0-9]/g, '')}`,
        title: `${sym} FY ${act.fiscalYear} AGM Dividend & Book Closure Resolution (${act.totalDividendPercent}% Total)`,
        summary: `Approved ${act.bonusSharePercent}% bonus shares and ${act.cashDividendPercent}% cash dividend totaling ${act.totalDividendPercent}% for FY ${act.fiscalYear}.`,
        bulletPoints: [
          `Bonus Share Distribution: ${act.bonusSharePercent}%`,
          `Cash Dividend Distribution: ${act.cashDividendPercent}%`,
          `Book Closure Date: ${act.bookClosureDate || 'Recorded in NEPSE Archive'}`
        ],
        fullTextParagraphs: [
          `At the ${sym} Annual General Meeting cycle for FY ${act.fiscalYear}, shareholders ratified a total dividend distribution of ${act.totalDividendPercent}%, comprising ${act.bonusSharePercent}% bonus equity and ${act.cashDividendPercent}% cash payout.`,
          `Recorded book closure date: ${act.bookClosureDate || 'Per NEPSE notice'}.`
        ],
        symbols: [sym]
      });
    });
  }

  if (!sym) {
    (params.macro?.exchangeNotices || []).slice(0, 6).forEach((n: any, idx: number) => {
      pubs.push({
        id: `pub_exch_${idx}_${String(n.id || idx).replace(/[^a-zA-Z0-9_-]/g, '_')}`,
        kind: 'OFFICIAL_NOTICE',
        issuerOrOutlet: 'NEPSE Official',
        publishedAt: String(n.publishedAt || params.macro?.asOfDate || new Date().toISOString().slice(0, 10)),
        referenceCode: `EXCH-${String(idx + 1).padStart(3, '0')}`,
        title: scrubOutboundUrls(String(n.title || 'NEPSE Exchange Notice')),
        summary: scrubOutboundUrls(String(n.body || n.title || 'Official exchange notice.')),
        bulletPoints: [
          'Issuing Authority: Nepal Stock Exchange (NEPSE)',
          `Target Ticker: ${n.symbol || 'Market-Wide'}`
        ],
        fullTextParagraphs: [
          scrubOutboundUrls(String(n.body || n.title)),
          'Published by NEPSE operations and listing compliance department for investors and member brokers.'
        ],
        symbols: n.symbol && n.symbol !== 'NEPSE' ? [String(n.symbol).toUpperCase()] : []
      });
    });

    (params.macro?.nrbDocuments || []).slice(0, 5).forEach((doc: any, idx: number) => {
      pubs.push({
        id: `pub_nrb_${idx}`,
        kind: 'REGULATORY_CIRCULAR',
        issuerOrOutlet: 'Nepal Rastra Bank (NRB)',
        publishedAt: String(doc.date || params.macro?.asOfDate || new Date().toISOString().slice(0, 10)),
        referenceCode: `NRB-${String(idx + 1).padStart(3, '0')}`,
        title: scrubOutboundUrls(String(doc.title || 'NRB Monetary Directive')),
        summary: `${doc.category || 'Central Bank Directive'} issued by ${doc.department || 'Nepal Rastra Bank'}.`,
        bulletPoints: [
          `Department: ${doc.department || 'Monetary Policy & Regulation'}`,
          `Category: ${doc.category || 'Directive'}`,
          `Circular Reference: ${doc.fileType || 'Official Notice'}`
        ],
        fullTextParagraphs: [
          `Nepal Rastra Bank (${doc.department || 'Central Bank'}) issued "${scrubOutboundUrls(String(doc.title))}".`,
          'Central bank liquidity policies, CD ratios, and interest corridors directly shape NEPSE BFIs and market breadth.'
        ],
        symbols: []
      });
    });
  }

  return pubs;
}

function buildBaselineAgmSummary(
  symbol: string,
  stock: any,
  detail: any,
  publications: CorporatePublication[]
): AgmVideoSummary[] {
  const latestDiv = detail?.corporateActions?.[0];
  const latestFiling = detail?.filingDocuments?.[0];
  const agmPub = publications.find((p) => p.kind === 'AGM_CALL');

  const resBullets = [
    agmPub
      ? agmPub.summary
      : `Ratification of audited financial statements and statutory auditor appointment for ${stock.name || symbol}.`,
    latestFiling
      ? `Presentation of FY ${latestFiling.fiscalYear} performance (${latestFiling.quarter}): Profit रू ${latestFiling.profit ? (latestFiling.profit / 1e7).toFixed(2) + ' Cr' : 'Filed'}, EPS रू ${latestFiling.eps ?? Number(stock.eps || 0).toFixed(2)}.`
      : `Review of trailing financial metrics: EPS रू ${Number(stock.eps || 0).toFixed(2)} and Book Value रू ${Number(stock.bookValue || 0).toFixed(1)}.`,
    'Authorization of Board of Directors to coordinate with SEBON, NEPSE, and sector regulators on capital and project compliance.'
  ];

  const divBullets = latestDiv
    ? [
        `FY ${latestDiv.fiscalYear} Total Distribution: ${latestDiv.totalDividendPercent}% (${latestDiv.bonusSharePercent}% bonus shares + ${latestDiv.cashDividendPercent}% cash dividend).`,
        `Recorded Book Closure Date: ${latestDiv.bookClosureDate || 'Filed with NEPSE'}.`
      ]
    : [
        `Trailing dividend yield stands at ${Number(stock.dividendYield || 0).toFixed(2)}% based on latest NEPSE filings.`,
        'Retained earnings prioritization aligned with capital adequacy and expansion commitments.'
      ];

  return [
    {
      id: `agm_base_${symbol}`,
      symbol,
      companyName: stock.name || symbol,
      title: `${stock.name || symbol} (${symbol}) Annual General Meeting & Shareholder Resolution Brief`,
      fiscalYear: latestDiv?.fiscalYear || latestFiling?.fiscalYear || 'FY 2081/82',
      meetingDate: latestDiv?.bookClosureDate || 'Latest AGM Cycle',
      videoId: null,
      channelName: 'NEPSE Corporate Registry Archive',
      durationLabel: 'Text Resolution Brief',
      isEmbedVerified: false,
      embedCheckNote: 'No verified YouTube AGM stream indexed yet — synchronized official AGM filing summary displayed.',
      summaryText: `${stock.name || symbol} (${symbol}) official AGM & corporate action briefing compiled from NEPSE corporate disclosures and statutory filings.`,
      keyResolutions: resBullets,
      dividendAndCapital: divBullets,
      managementQaHighlights: [
        `Shareholder focus on ${stock.sector || 'sector'} margin trajectory and capital deployment efficiency.`
      ],
      operationalOutlook: [
        `Trading at रू ${Number(stock.ltp || 0).toFixed(1)} with 52-week range रू ${stock.low52w || 0} – ${stock.high52w || 0}.`
      ],
      sourceLabel: 'NEPSE Official Disclosures'
    }
  ];
}

function buildBaselinePeople(symbol: string, stock: any): CorporatePersonProfile[] {
  const sector = String(stock?.sector || 'NEPSE Listed');
  const isBank = sector.toLowerCase().includes('bank') || sector.toLowerCase().includes('finance');
  const isHydro = sector.toLowerCase().includes('hydro');

  return [
    {
      id: `person_${symbol}_chair`,
      fullName: `${symbol} Board Chairperson`,
      roleTitle: 'Chairman of the Board',
      category: 'BOARD',
      tenureLabel: 'Current AGM Term',
      ownershipPct: null,
      backgroundSummary: `Chairs the Board of Directors of ${stock?.name || symbol}, overseeing AGM resolutions, audit governance, and strategic capital allocation. Click "Vet & Sync Intel" to resolve named directors from latest filings.`,
      governanceNote: 'Subject to NEPSE corporate governance & SEBON director disclosure norms.',
      interlockingCompanies: []
    },
    {
      id: `person_${symbol}_ceo`,
      fullName: `${symbol} Chief Executive Officer`,
      roleTitle: isBank ? 'Chief Executive Officer (CEO)' : 'Managing Director / CEO',
      category: 'EXECUTIVE',
      tenureLabel: 'Executive Mandate',
      ownershipPct: null,
      backgroundSummary: isBank
        ? `Leads credit underwriting, NRB CAR/CD compliance, NPL recovery, and digital banking transformation at ${symbol}.`
        : isHydro
        ? `Directs plant operations, NEA PPA coordination, hydrology risk control, and capex execution at ${symbol}.`
        : `Executes operational scale, working-capital discipline, and quarterly financial delivery for ${symbol}.`,
      governanceNote: 'Executive leadership accountability reviewed quarterly by the Audit & Risk Committee.',
      interlockingCompanies: []
    },
    {
      id: `person_${symbol}_promoters`,
      fullName: `${symbol} Promoter & Institutional Group`,
      roleTitle: 'Major Promoter Shareholding Bloc',
      category: 'PROMOTER',
      tenureLabel: 'Founding Equity Anchor',
      ownershipPct: isBank ? 51 : null,
      backgroundSummary: `Core promoter shareholder bloc anchoring long-term board representation and lock-in compliance under SEBON promoter-to-public conversion rules.`,
      governanceNote: 'Promoter share lock-in & pledge disclosures governed by CDS & Clearing / SEBON directives.',
      interlockingCompanies: []
    }
  ];
}

async function resolveVerifiedVideoMeta(
  rawVideoCandidate: unknown,
  fallbackChannel: string,
  groundedChunks: GroundedYouTubeChunk[]
): Promise<{
  videoId: string | null;
  isEmbedVerified: boolean;
  embedCheckNote: string;
  resolvedTitle?: string;
  resolvedChannel?: string;
  isGroundedMatch: boolean;
}> {
  const candidateId = extractYouTubeVideoId(rawVideoCandidate);
  if (!candidateId) {
    return {
      videoId: null,
      isEmbedVerified: false,
      embedCheckNote: 'Archive briefing compiled from filings & outlets (no embeddable stream ID returned).',
      isGroundedMatch: false
    };
  }

  const isGroundedMatch = groundedChunks.some((g) => g.videoId === candidateId);
  const oembed = await verifyYouTubeOEmbed(candidateId);

  if (oembed.exists && oembed.embedAllowed) {
    return {
      videoId: candidateId,
      isEmbedVerified: true,
      embedCheckNote: isGroundedMatch
        ? 'Verified YouTube stream (Google Search grounded + oEmbed playback confirmed)'
        : 'Verified YouTube oEmbed playback confirmed',
      resolvedTitle: oembed.title,
      resolvedChannel: oembed.authorName || fallbackChannel,
      isGroundedMatch
    };
  }

  if (oembed.exists && !oembed.embedAllowed) {
    return {
      videoId: null,
      isEmbedVerified: false,
      embedCheckNote: 'Uploader disabled third-party embed — verified text summary & fact-check preserved below.',
      isGroundedMatch
    };
  }

  return {
    videoId: null,
    isEmbedVerified: false,
    embedCheckNote: 'Video ID could not be verified via YouTube oEmbed — text briefing preserved without dead player.',
    isGroundedMatch: false
  };
}

function enrichCrossCompanyPeopleLinks(
  symbol: string,
  people: CorporatePersonProfile[],
  allBundles: Record<string, TickerIntelligenceBundle>
): CorporatePersonProfile[] {
  return people.map((person) => {
    const normName = person.fullName.trim().toLowerCase();
    const existingLinks = new Map<string, InterlockingCompanyLink>();
    for (const link of person.interlockingCompanies || []) {
      const linkSym = String(link.symbol || '').trim().toUpperCase();
      if (linkSym && linkSym !== symbol) {
        existingLinks.set(linkSym, {
          symbol: linkSym,
          companyName: scrubOutboundUrls(String(link.companyName || linkSym)),
          role: scrubOutboundUrls(String(link.role || 'Director / Promoter'))
        });
      }
    }

    if (normName && !normName.includes('chairperson') && !normName.includes('chief executive') && !normName.includes('promoter &')) {
      for (const bundle of Object.values(allBundles)) {
        if (bundle.symbol === symbol) continue;
        const match = (bundle.keyPeople || []).find(
          (other) => other.fullName.trim().toLowerCase() === normName
        );
        if (match && !existingLinks.has(bundle.symbol)) {
          existingLinks.set(bundle.symbol, {
            symbol: bundle.symbol,
            companyName: bundle.companyName,
            role: match.roleTitle
          });
        }
      }
    }

    return {
      ...person,
      interlockingCompanies: Array.from(existingLinks.values()).slice(0, 10)
    };
  });
}

export async function discoverTickerIntelligence(
  rawSymbol: string,
  forceRefresh = false
): Promise<TickerIntelligenceBundle> {
  const symbol = String(rawSymbol || '').trim().toUpperCase();
  if (!symbol) {
    throw new Error('Missing stock symbol.');
  }

  const store = readJsonFile<TickerIntelStore>(TICKER_INTEL_CACHE_PATH, { bundles: {} });
  const existing = store.bundles[symbol];
  if (!forceRefresh && existing && existing.isWebGrounded) {
    const ageMs = Date.now() - new Date(existing.researchedAt).getTime();
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < TICKER_INTEL_TTL_MS) {
      return {
        ...existing,
        keyPeople: enrichCrossCompanyPeopleLinks(symbol, existing.keyPeople, store.bundles)
      };
    }
  }

  const [snapshot, detail, macro] = await Promise.all([
    MarketSnapshotEngine.getCurrentSnapshot(),
    nepseRealDataService.getStockDetail(symbol, false),
    nepseRealDataService.getMacroAndRegulatory()
  ]);

  const stock = snapshot.stocks.find((s) => s.symbol.toUpperCase() === symbol) || {
    symbol,
    name: symbol,
    sector: 'NEPSE Listed',
    ltp: 0,
    changePercent: 0,
    eps: 0,
    peRatio: 0,
    bookValue: 0,
    marketCapCrores: 0,
    dividendYield: 0,
    high52w: 0,
    low52w: 0
  };

  const syncedPubs = buildSyncedOfficialPublications({ symbol, stock, detail, macro });
  const baselineAgm = buildBaselineAgmSummary(symbol, stock, detail, syncedPubs);
  const baselinePeople = buildBaselinePeople(symbol, stock);

  const fallbackBundle: TickerIntelligenceBundle = {
    symbol,
    companyName: stock.name || symbol,
    researchedAt: new Date().toISOString(),
    isWebGrounded: false,
    agmBriefings: baselineAgm,
    vettedVideos: [],
    publications: syncedPubs,
    keyPeople: baselinePeople
  };

  const ai = getAiClient();
  if (!ai) {
    store.bundles[symbol] = fallbackBundle;
    writeJsonFile(TICKER_INTEL_CACHE_PATH, store);
    return fallbackBundle;
  }

  try {
    const divContext = (detail.corporateActions || [])
      .slice(0, 4)
      .map((a) => `FY ${a.fiscalYear}: ${a.totalDividendPercent}% (${a.bonusSharePercent}% bonus, ${a.cashDividendPercent}% cash, book close ${a.bookClosureDate || 'N/A'})`)
      .join('; ');
    const filingContext = (detail.filingDocuments || [])
      .slice(0, 4)
      .map((f) => `${f.fiscalYear} ${f.quarter}: Profit ${f.profit ?? 'N/A'}, EPS ${f.eps ?? 'N/A'}, NetWorth ${f.netWorthPerShare ?? 'N/A'}`)
      .join('; ');
    const discContext = (detail.disclosures || [])
      .slice(0, 5)
      .map((d) => `[${d.publishedAt}] ${d.title}: ${d.body}`)
      .join(' | ');

    const prompt = `You are a Senior Corporate Governance, Media Verification & Equity Intelligence Analyst for the Nepal Stock Exchange (NEPSE).
Research **${stock.name} (${symbol})** (Sector: ${stock.sector}) using Google Search across NEPSE disclosures, annual reports, AGM coverage, ShareSansar, Merolagani, NepseAlpha, Bizmandu, Clickmandu, and YouTube broadcasts.

SYNCHRONIZED LIVE NEPSE RECORD FOR ${symbol}:
- LTP: NPR ${Number(stock.ltp || 0).toFixed(1)} | EPS: NPR ${Number(stock.eps || 0).toFixed(2)} | P/E: ${Number(stock.peRatio || 0).toFixed(1)}x | Book Value: NPR ${Number(stock.bookValue || 0).toFixed(1)} | Market Cap: NPR ${Number(stock.marketCapCrores || 0).toFixed(1)} Cr
- Recorded Dividends: ${divContext || 'None in cache'}
- Recorded Filings: ${filingContext || 'None in cache'}
- Recent NEPSE Notices: ${discContext || 'None in cache'}

GATHER AND RETURN ONLY VERIFIABLE FACTS FOR ALL 4 INTELLIGENCE STREAMS:
1. **AGM Video & Meeting Bullet Summaries ("agmBriefings")**: Find real YouTube videos of ${stock.name} (${symbol}) AGMs, SGM, or management press briefings (return the exact YouTube URL or 11-char video ID ONLY if found in search results, otherwise empty string ""). Summarize the AGM resolutions in clear bullet points across "keyResolutions", "dividendAndCapital", "managementQaHighlights", and "operationalOutlook".
2. **YouTube Financial News & Vetting ("vettedVideos")**: Find real YouTube coverage/interviews discussing ${symbol} (e.g., ShareSansar, Merolagani, Arthasarokar, Bizmandu, NEPSE analysts). Extract concrete factual claims made in the video and cross-check each claim against the synchronized NEPSE disclosures/filings above ("CORROBORATED", "UNVERIFIED", or "CONTRADICTED").
3. **Corporate Newsletters & Official Notices ("publications")**: Gather AGM call notices, shareholder letters/newsletters, credit-rating updates, or regulatory circulars for ${symbol} with bullet points and full in-app readable text.
4. **Every Key Person Related to the Stock ("keyPeople")**: List the real Chairperson, CEO/MD, Promoter Directors, Independent Directors, Company Secretary, and major institutional/group promoters (e.g., CIT, EPF, industrial conglomerates). Include tenure, shareholding % if publicly disclosed (else null), background, and **interlockingCompanies** (other NEPSE companies where this person or promoter group holds a board seat or anchor stake).
STRICT PRIVACY & ZERO-LINK RULE: NEVER include personal phone numbers, emails, or home addresses. NEVER put raw http/https URLs inside prose/titles/bullets (only inside "youtubeUrlOrId" field when returning a grounded YouTube video).

Return ONLY valid JSON:
{
  "agmBriefings": [
    {
      "title": "Meeting title",
      "fiscalYear": "FY 2081/82",
      "meetingDate": "YYYY-MM-DD",
      "youtubeUrlOrId": "https://www.youtube.com/watch?v=... or empty string",
      "channelName": "Channel name",
      "durationLabel": "e.g. 18 min",
      "summaryText": "2-sentence overview",
      "keyResolutions": ["Bullet 1", "Bullet 2"],
      "dividendAndCapital": ["Bullet 1"],
      "managementQaHighlights": ["Bullet 1"],
      "operationalOutlook": ["Bullet 1"],
      "sourceLabel": "NEPSE / Channel"
    }
  ],
  "vettedVideos": [
    {
      "title": "Video title",
      "channelName": "Channel name",
      "publishedAt": "YYYY-MM-DD",
      "youtubeUrlOrId": "https://www.youtube.com/watch?v=... or empty string",
      "durationLabel": "e.g. 12 min",
      "symbols": ["${symbol}"],
      "vettingRationale": "Why the video passes or triggers caution against NEPSE filings",
      "summaryBullets": ["Bullet 1", "Bullet 2"],
      "claimChecks": [
        { "claim": "Specific claim made in video", "status": "CORROBORATED | UNVERIFIED | CONTRADICTED", "matchedNoticeOrFiling": "Matched NEPSE notice or filing reference" }
      ],
      "corroboratingNotices": ["Official notice reference"]
    }
  ],
  "publications": [
    {
      "kind": "OFFICIAL_NOTICE | NEWSLETTER | AGM_CALL | REGULATORY_CIRCULAR",
      "issuerOrOutlet": "Issuer or outlet name",
      "publishedAt": "YYYY-MM-DD",
      "referenceCode": "Circular / Issue ref",
      "title": "Headline",
      "summary": "2-sentence summary",
      "bulletPoints": ["Point 1", "Point 2"],
      "fullTextParagraphs": ["Paragraph 1...", "Paragraph 2..."]
    }
  ],
  "keyPeople": [
    {
      "fullName": "Full Name",
      "roleTitle": "Chairman | CEO | Independent Director | Promoter Director | Company Secretary",
      "category": "BOARD | EXECUTIVE | PROMOTER",
      "tenureLabel": "e.g. Since 2079 BS",
      "ownershipPct": null,
      "backgroundSummary": "Professional background and role at company",
      "governanceNote": "Governance or promoter lock-in note",
      "interlockingCompanies": [
        { "symbol": "OTHER_SYM", "companyName": "Company Name", "role": "Director / Anchor" }
      ]
    }
  ]
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }]
      }
    });

    const parsed = parseJsonFromGeminiText(response.text || '');
    const groundedChunks = extractGroundedYouTubeChunks(response);

    if (!parsed || typeof parsed !== 'object') {
      store.bundles[symbol] = fallbackBundle;
      writeJsonFile(TICKER_INTEL_CACHE_PATH, store);
      return fallbackBundle;
    }

    const rawAgms = Array.isArray(parsed.agmBriefings) ? parsed.agmBriefings.slice(0, 6) : [];
    const agmBriefings: AgmVideoSummary[] = await Promise.all(
      rawAgms.map(async (item: any, idx: number): Promise<AgmVideoSummary> => {
        const rawVid = item?.youtubeUrlOrId || item?.videoId || groundedChunks[idx]?.videoId;
        const vidMeta = await resolveVerifiedVideoMeta(
          rawVid,
          scrubOutboundUrls(String(item?.channelName || 'Company Broadcast')),
          groundedChunks
        );
        return {
          id: `agm_${symbol}_${idx}_${Date.now().toString(36)}`,
          symbol,
          companyName: stock.name || symbol,
          title: scrubOutboundUrls(String(item?.title || vidMeta.resolvedTitle || `${symbol} AGM Briefing`)),
          fiscalYear: scrubOutboundUrls(String(item?.fiscalYear || 'FY 2081/82')),
          meetingDate: scrubOutboundUrls(String(item?.meetingDate || 'Recent Session')),
          videoId: vidMeta.videoId,
          channelName: vidMeta.resolvedChannel || scrubOutboundUrls(String(item?.channelName || 'Official Broadcast')),
          durationLabel: scrubOutboundUrls(String(item?.durationLabel || 'Recorded Session')),
          isEmbedVerified: vidMeta.isEmbedVerified,
          embedCheckNote: vidMeta.embedCheckNote,
          summaryText: scrubOutboundUrls(String(item?.summaryText || '')),
          keyResolutions: Array.isArray(item?.keyResolutions)
            ? item.keyResolutions.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 8)
            : [],
          dividendAndCapital: Array.isArray(item?.dividendAndCapital)
            ? item.dividendAndCapital.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
            : [],
          managementQaHighlights: Array.isArray(item?.managementQaHighlights)
            ? item.managementQaHighlights.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
            : [],
          operationalOutlook: Array.isArray(item?.operationalOutlook)
            ? item.operationalOutlook.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
            : [],
          sourceLabel: scrubOutboundUrls(String(item?.sourceLabel || 'AGM Coverage & NEPSE Filings'))
        };
      })
    );

    const rawVideos = Array.isArray(parsed.vettedVideos) ? parsed.vettedVideos.slice(0, 8) : [];
    const vettedVideos: VettedVideoBriefing[] = await Promise.all(
      rawVideos.map(async (item: any, idx: number): Promise<VettedVideoBriefing> => {
        const rawVid = item?.youtubeUrlOrId || item?.videoId;
        const rawChannel = scrubOutboundUrls(String(item?.channelName || 'Nepali Financial Channel'));
        const vidMeta = await resolveVerifiedVideoMeta(rawVid, rawChannel, groundedChunks);
        const channelName = vidMeta.resolvedChannel || rawChannel;
        const channelTier = classifyChannelTier(channelName);

        const claimChecks: VettedClaimCheck[] = Array.isArray(item?.claimChecks)
          ? item.claimChecks.slice(0, 6).map((c: any) => {
              const st = String(c?.status || 'UNVERIFIED').toUpperCase();
              const status: VettedClaimCheck['status'] =
                st === 'CORROBORATED' || st === 'CONTRADICTED' ? st : 'UNVERIFIED';
              return {
                claim: scrubOutboundUrls(String(c?.claim || 'Market commentary statement')),
                status,
                matchedNoticeOrFiling: scrubOutboundUrls(
                  String(c?.matchedNoticeOrFiling || 'Compared against NEPSE disclosure registry')
                )
              };
            })
          : [];

        const corroboratingNotices = Array.isArray(item?.corroboratingNotices)
          ? item.corroboratingNotices.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
          : [];

        const { trustScore, verdict } = computeVettingOutcome({
          channelTier,
          isEmbedVerified: vidMeta.isEmbedVerified,
          isGroundedMatch: vidMeta.isGroundedMatch,
          claimChecks,
          corroboratingNotices
        });

        const rawSyms = Array.isArray(item?.symbols)
          ? item.symbols.map((s: unknown) => String(s).trim().toUpperCase()).filter(Boolean)
          : [symbol];

        return {
          id: `vid_${symbol}_${idx}_${Date.now().toString(36)}`,
          title: scrubOutboundUrls(String(item?.title || vidMeta.resolvedTitle || `${symbol} Market Coverage`)),
          channelName,
          channelTier,
          publishedAt: scrubOutboundUrls(String(item?.publishedAt || new Date().toISOString().slice(0, 10))),
          videoId: vidMeta.videoId,
          durationLabel: scrubOutboundUrls(String(item?.durationLabel || 'Video Briefing')),
          symbols: Array.from(new Set([symbol, ...rawSyms])).slice(0, 8),
          isEmbedVerified: vidMeta.isEmbedVerified,
          embedCheckNote: vidMeta.embedCheckNote,
          verdict,
          trustScore,
          vettingRationale: scrubOutboundUrls(
            String(
              item?.vettingRationale ||
                `Evaluated ${channelTier} source credibility and cross-checked claims against ${symbol} NEPSE filings.`
            )
          ),
          summaryBullets: Array.isArray(item?.summaryBullets)
            ? item.summaryBullets.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 8)
            : [],
          claimChecks,
          corroboratingNotices
        };
      })
    );

    const aiPubs: CorporatePublication[] = Array.isArray(parsed.publications)
      ? parsed.publications.slice(0, 10).map((p: any, idx: number) => ({
          id: `pub_ai_${symbol}_${idx}_${Date.now().toString(36)}`,
          kind: normalizePublicationKind(String(p?.kind || 'OFFICIAL_NOTICE')),
          issuerOrOutlet: scrubOutboundUrls(String(p?.issuerOrOutlet || `${symbol} Secretariat`)),
          publishedAt: scrubOutboundUrls(String(p?.publishedAt || new Date().toISOString().slice(0, 10))),
          referenceCode: scrubOutboundUrls(String(p?.referenceCode || `${symbol}-${idx + 1}`)),
          title: scrubOutboundUrls(String(p?.title || `${symbol} Publication`)),
          summary: scrubOutboundUrls(String(p?.summary || '')),
          bulletPoints: Array.isArray(p?.bulletPoints)
            ? p.bulletPoints.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 8)
            : [],
          fullTextParagraphs: Array.isArray(p?.fullTextParagraphs)
            ? p.fullTextParagraphs.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 10)
            : [scrubOutboundUrls(String(p?.summary || ''))],
          symbols: [symbol]
        }))
      : [];

    const rawPeople = Array.isArray(parsed.keyPeople) ? parsed.keyPeople.slice(0, 20) : [];
    const parsedPeople: CorporatePersonProfile[] = rawPeople
      .filter((p: any) => p && String(p.fullName || '').trim().length >= 2)
      .map((p: any, idx: number) => {
        const roleTitle = scrubOutboundUrls(String(p.roleTitle || 'Director'));
        const ownershipRaw = typeof p.ownershipPct === 'number' && Number.isFinite(p.ownershipPct)
          ? Math.max(0, Math.min(100, Number(p.ownershipPct)))
          : null;
        return {
          id: `person_${symbol}_${idx}_${String(p.fullName).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`,
          fullName: scrubOutboundUrls(String(p.fullName)),
          roleTitle,
          category: normalizePersonCategory(String(p.category || ''), roleTitle),
          tenureLabel: scrubOutboundUrls(String(p.tenureLabel || 'Current Term')),
          ownershipPct: ownershipRaw,
          backgroundSummary: scrubOutboundUrls(String(p.backgroundSummary || '')),
          governanceNote: scrubOutboundUrls(String(p.governanceNote || 'Disclosed in NEPSE corporate governance filings.')),
          interlockingCompanies: Array.isArray(p.interlockingCompanies)
            ? p.interlockingCompanies
                .filter((l: any) => l && l.symbol)
                .slice(0, 8)
                .map((l: any) => ({
                  symbol: String(l.symbol).trim().toUpperCase(),
                  companyName: scrubOutboundUrls(String(l.companyName || l.symbol)),
                  role: scrubOutboundUrls(String(l.role || 'Board / Promoter Link'))
                }))
            : []
        };
      });

    const finalAgms = agmBriefings.length > 0 ? agmBriefings : baselineAgm;
    const finalPeople = enrichCrossCompanyPeopleLinks(
      symbol,
      parsedPeople.length > 0 ? parsedPeople : baselinePeople,
      store.bundles
    );
    const mergedPubs = [...aiPubs, ...syncedPubs].slice(0, 18);

    const bundle: TickerIntelligenceBundle = {
      symbol,
      companyName: stock.name || symbol,
      researchedAt: new Date().toISOString(),
      isWebGrounded: true,
      agmBriefings: finalAgms,
      vettedVideos,
      publications: mergedPubs,
      keyPeople: finalPeople
    };

    store.bundles[symbol] = bundle;
    writeJsonFile(TICKER_INTEL_CACHE_PATH, store);
    return bundle;
  } catch (err: any) {
    console.warn(`[CorporateIntelligence] Grounded enrichment fallback for ${symbol}:`, err?.message || err);
    store.bundles[symbol] = fallbackBundle;
    writeJsonFile(TICKER_INTEL_CACHE_PATH, store);
    return fallbackBundle;
  }
}

export async function discoverMarketMediaFeed(options?: {
  symbol?: string;
  forceRefresh?: boolean;
}): Promise<{
  researchedAt: string;
  isWebGrounded: boolean;
  agmBriefings: AgmVideoSummary[];
  vettedVideos: VettedVideoBriefing[];
  publications: CorporatePublication[];
}> {
  const symbolFilter = options?.symbol?.trim().toUpperCase() || '';
  const forceRefresh = Boolean(options?.forceRefresh);

  if (symbolFilter) {
    const bundle = await discoverTickerIntelligence(symbolFilter, forceRefresh);
    return {
      researchedAt: bundle.researchedAt,
      isWebGrounded: bundle.isWebGrounded,
      agmBriefings: bundle.agmBriefings,
      vettedVideos: bundle.vettedVideos,
      publications: bundle.publications
    };
  }

  const [snapshot, macro] = await Promise.all([
    MarketSnapshotEngine.getCurrentSnapshot(),
    nepseRealDataService.getMacroAndRegulatory()
  ]);

  const officialPubs = buildSyncedOfficialPublications({ macro });
  const mediaCache = readJsonFile<MarketMediaFeedStore>(MEDIA_FEED_CACHE_PATH, {
    researchedAt: null,
    isWebGrounded: false,
    agmBriefings: [],
    vettedVideos: [],
    publications: []
  });

  const ageMs = mediaCache.researchedAt
    ? Date.now() - new Date(mediaCache.researchedAt).getTime()
    : Number.POSITIVE_INFINITY;
  const needsRefresh =
    forceRefresh ||
    (mediaCache.agmBriefings.length === 0 && mediaCache.vettedVideos.length === 0) ||
    !Number.isFinite(ageMs) ||
    ageMs > MARKET_MEDIA_TTL_MS;

  if (needsRefresh) {
    const ai = getAiClient();
    if (ai) {
      try {
        const activeTickers = [...snapshot.stocks]
          .sort((a, b) => b.turnover - a.turnover)
          .slice(0, 8)
          .map((s) => `${s.symbol} (${s.name}, LTP रू ${s.ltp.toFixed(1)}, EPS रू ${s.eps.toFixed(2)})`)
          .join('; ');

        const noticeDigest = (macro.disclosures || [])
          .slice(0, 8)
          .map((d) => `[${d.symbol || 'NEPSE'} · ${d.publishedAt}] ${d.title}`)
          .join(' | ');

        const prompt = `You are the Chief Verification & Corporate Media Editor for Nepse Stonk (Nepal Stock Exchange).
Use Google Search grounding across ShareSansar, Merolagani, NepseAlpha, Bizmandu, Clickmandu, NEPSE disclosures, and YouTube Nepali business/market channels to gather:
1. **AGM Video Briefings ("agmBriefings")**: 3 to 4 real recorded NEPSE company Annual General Meetings or earnings briefings on YouTube (include exact YouTube URL/video ID ONLY if confirmed in search results, else "") with structured bullet-point meeting summaries.
2. **Vetted YouTube Financial News ("vettedVideos")**: 4 to 6 real YouTube NEPSE market commentary / company interview / sector analysis videos from Nepali channels. Cross-check their factual claims against official NEPSE/NRB notices & active market figures below so users see what is CORROBORATED vs UNVERIFIED vs CONTRADICTED.
3. **Corporate Newsletters & Notices ("publications")**: 3 to 4 recent shareholder newsletters, AGM call summaries, or corporate circulars from NEPSE companies.

SYNCHRONIZED MARKET CONTEXT (${snapshot.date}):
- NEPSE Index: ${snapshot.marketSummary.nepseIndex.toFixed(2)} (${snapshot.marketSummary.nepseChangePercent >= 0 ? '+' : ''}${snapshot.marketSummary.nepseChangePercent.toFixed(2)}%)
- Active Leaders: ${activeTickers}
- Official Disclosures: ${noticeDigest || 'Active NEPSE session'}

STRICT COMPLIANCE: Never output http/https URLs inside titles, summaries, bullets, or paragraphs (only place YouTube URL/ID inside "youtubeUrlOrId"). Return ONLY valid JSON:
{
  "agmBriefings": [
    {
      "symbol": "NABIL",
      "companyName": "Nabil Bank Limited",
      "title": "AGM Video Title",
      "fiscalYear": "FY 2081/82",
      "meetingDate": "YYYY-MM-DD",
      "youtubeUrlOrId": "",
      "channelName": "Channel name",
      "durationLabel": "22 min",
      "summaryText": "Overview",
      "keyResolutions": ["Resolution 1", "Resolution 2"],
      "dividendAndCapital": ["Dividend bullet"],
      "managementQaHighlights": ["Q&A bullet"],
      "operationalOutlook": ["Outlook bullet"],
      "sourceLabel": "Channel / NEPSE"
    }
  ],
  "vettedVideos": [
    {
      "title": "Video Title",
      "channelName": "ShareSansar | Merolagani | Arthasarokar | Bizmandu",
      "publishedAt": "YYYY-MM-DD",
      "youtubeUrlOrId": "",
      "durationLabel": "14 min",
      "symbols": ["NABIL"],
      "vettingRationale": "Cross-check notes against official NEPSE & NRB records",
      "summaryBullets": ["Bullet 1", "Bullet 2"],
      "claimChecks": [
        { "claim": "Claim stated in video", "status": "CORROBORATED | UNVERIFIED | CONTRADICTED", "matchedNoticeOrFiling": "Reference" }
      ],
      "corroboratingNotices": ["NEPSE/NRB ref"]
    }
  ],
  "publications": [
    {
      "kind": "NEWSLETTER | AGM_CALL | OFFICIAL_NOTICE",
      "issuerOrOutlet": "Company / Outlet",
      "publishedAt": "YYYY-MM-DD",
      "referenceCode": "Ref",
      "title": "Headline",
      "summary": "Summary",
      "symbols": ["NABIL"],
      "bulletPoints": ["Bullet 1"],
      "fullTextParagraphs": ["Paragraph 1...", "Paragraph 2..."]
    }
  ]
}`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }]
          }
        });

        const parsed = parseJsonFromGeminiText(response.text || '');
        const groundedChunks = extractGroundedYouTubeChunks(response);

        if (parsed && typeof parsed === 'object') {
          const rawAgms = Array.isArray(parsed.agmBriefings) ? parsed.agmBriefings.slice(0, 6) : [];
          const agms: AgmVideoSummary[] = await Promise.all(
            rawAgms.map(async (item: any, idx: number) => {
              const sym = String(item?.symbol || 'NEPSE').trim().toUpperCase();
              const vidMeta = await resolveVerifiedVideoMeta(
                item?.youtubeUrlOrId || item?.videoId,
                scrubOutboundUrls(String(item?.channelName || 'NEPSE Coverage')),
                groundedChunks
              );
              return {
                id: `mkt_agm_${sym}_${idx}_${Date.now().toString(36)}`,
                symbol: sym,
                companyName: scrubOutboundUrls(String(item?.companyName || sym)),
                title: scrubOutboundUrls(String(item?.title || vidMeta.resolvedTitle || `${sym} AGM Summary`)),
                fiscalYear: scrubOutboundUrls(String(item?.fiscalYear || 'FY 2081/82')),
                meetingDate: scrubOutboundUrls(String(item?.meetingDate || 'Recent Session')),
                videoId: vidMeta.videoId,
                channelName: vidMeta.resolvedChannel || scrubOutboundUrls(String(item?.channelName || 'Corporate Broadcast')),
                durationLabel: scrubOutboundUrls(String(item?.durationLabel || 'Recorded Session')),
                isEmbedVerified: vidMeta.isEmbedVerified,
                embedCheckNote: vidMeta.embedCheckNote,
                summaryText: scrubOutboundUrls(String(item?.summaryText || '')),
                keyResolutions: Array.isArray(item?.keyResolutions)
                  ? item.keyResolutions.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 8)
                  : [],
                dividendAndCapital: Array.isArray(item?.dividendAndCapital)
                  ? item.dividendAndCapital.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
                  : [],
                managementQaHighlights: Array.isArray(item?.managementQaHighlights)
                  ? item.managementQaHighlights.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
                  : [],
                operationalOutlook: Array.isArray(item?.operationalOutlook)
                  ? item.operationalOutlook.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
                  : [],
                sourceLabel: scrubOutboundUrls(String(item?.sourceLabel || 'AGM Coverage'))
              };
            })
          );

          const rawVids = Array.isArray(parsed.vettedVideos) ? parsed.vettedVideos.slice(0, 8) : [];
          const vids: VettedVideoBriefing[] = await Promise.all(
            rawVids.map(async (item: any, idx: number) => {
              const rawChannel = scrubOutboundUrls(String(item?.channelName || 'Financial Channel'));
              const vidMeta = await resolveVerifiedVideoMeta(
                item?.youtubeUrlOrId || item?.videoId,
                rawChannel,
                groundedChunks
              );
              const channelName = vidMeta.resolvedChannel || rawChannel;
              const channelTier = classifyChannelTier(channelName);
              const claimChecks: VettedClaimCheck[] = Array.isArray(item?.claimChecks)
                ? item.claimChecks.slice(0, 6).map((c: any) => {
                    const st = String(c?.status || 'UNVERIFIED').toUpperCase();
                    return {
                      claim: scrubOutboundUrls(String(c?.claim || 'Commentary claim')),
                      status: st === 'CORROBORATED' || st === 'CONTRADICTED' ? st : 'UNVERIFIED',
                      matchedNoticeOrFiling: scrubOutboundUrls(String(c?.matchedNoticeOrFiling || 'NEPSE Registry'))
                    };
                  })
                : [];
              const corroboratingNotices = Array.isArray(item?.corroboratingNotices)
                ? item.corroboratingNotices.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 6)
                : [];
              const { trustScore, verdict } = computeVettingOutcome({
                channelTier,
                isEmbedVerified: vidMeta.isEmbedVerified,
                isGroundedMatch: vidMeta.isGroundedMatch,
                claimChecks,
                corroboratingNotices
              });
              return {
                id: `mkt_vid_${idx}_${Date.now().toString(36)}`,
                title: scrubOutboundUrls(String(item?.title || vidMeta.resolvedTitle || 'NEPSE Market Video Briefing')),
                channelName,
                channelTier,
                publishedAt: scrubOutboundUrls(String(item?.publishedAt || new Date().toISOString().slice(0, 10))),
                videoId: vidMeta.videoId,
                durationLabel: scrubOutboundUrls(String(item?.durationLabel || 'Video Briefing')),
                symbols: Array.isArray(item?.symbols)
                  ? item.symbols.map((s: unknown) => String(s).trim().toUpperCase()).filter(Boolean).slice(0, 8)
                  : [],
                isEmbedVerified: vidMeta.isEmbedVerified,
                embedCheckNote: vidMeta.embedCheckNote,
                verdict,
                trustScore,
                vettingRationale: scrubOutboundUrls(String(item?.vettingRationale || 'Verified against NEPSE notices.')),
                summaryBullets: Array.isArray(item?.summaryBullets)
                  ? item.summaryBullets.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 8)
                  : [],
                claimChecks,
                corroboratingNotices
              };
            })
          );

          const pubs: CorporatePublication[] = Array.isArray(parsed.publications)
            ? parsed.publications.slice(0, 8).map((p: any, idx: number) => ({
                id: `mkt_pub_${idx}_${Date.now().toString(36)}`,
                kind: normalizePublicationKind(String(p?.kind || 'NEWSLETTER')),
                issuerOrOutlet: scrubOutboundUrls(String(p?.issuerOrOutlet || 'NEPSE Issuer')),
                publishedAt: scrubOutboundUrls(String(p?.publishedAt || new Date().toISOString().slice(0, 10))),
                referenceCode: scrubOutboundUrls(String(p?.referenceCode || `PUB-${idx + 1}`)),
                title: scrubOutboundUrls(String(p?.title || 'Shareholder Newsletter')),
                summary: scrubOutboundUrls(String(p?.summary || '')),
                bulletPoints: Array.isArray(p?.bulletPoints)
                  ? p.bulletPoints.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 8)
                  : [],
                fullTextParagraphs: Array.isArray(p?.fullTextParagraphs)
                  ? p.fullTextParagraphs.map((s: unknown) => scrubOutboundUrls(String(s))).filter(Boolean).slice(0, 10)
                  : [scrubOutboundUrls(String(p?.summary || ''))],
                symbols: Array.isArray(p?.symbols)
                  ? p.symbols.map((s: unknown) => String(s).trim().toUpperCase()).filter(Boolean).slice(0, 8)
                  : []
              }))
            : [];

          mediaCache.researchedAt = new Date().toISOString();
          mediaCache.isWebGrounded = true;
          mediaCache.agmBriefings = agms;
          mediaCache.vettedVideos = vids;
          mediaCache.publications = pubs;
          writeJsonFile(MEDIA_FEED_CACHE_PATH, mediaCache);
        }
      } catch (err: any) {
        console.warn('[MarketMediaFeed] Grounded refresh skipped:', err?.message || err);
      }
    }
  }

  // Merge ticker-level cached intelligence bundles into market feed
  const tickerStore = readJsonFile<TickerIntelStore>(TICKER_INTEL_CACHE_PATH, { bundles: {} });
  const tickerAgms: AgmVideoSummary[] = [];
  const tickerVids: VettedVideoBriefing[] = [];
  const tickerPubs: CorporatePublication[] = [];
  for (const b of Object.values(tickerStore.bundles)) {
    tickerAgms.push(...(b.agmBriefings || []));
    tickerVids.push(...(b.vettedVideos || []));
    tickerPubs.push(...(b.publications || []));
  }

  const dedupeByIdOrTitle = <T extends { id: string; title: string }>(arr: T[]): T[] => {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const item of arr) {
      const key = item.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  };

  return {
    researchedAt: mediaCache.researchedAt || new Date().toISOString(),
    isWebGrounded: mediaCache.isWebGrounded,
    agmBriefings: dedupeByIdOrTitle([...mediaCache.agmBriefings, ...tickerAgms]).slice(0, 20),
    vettedVideos: dedupeByIdOrTitle([...mediaCache.vettedVideos, ...tickerVids]).slice(0, 24),
    publications: dedupeByIdOrTitle([...mediaCache.publications, ...officialPubs, ...tickerPubs]).slice(0, 32)
  };
}

export async function getCorporatePeopleForSymbol(
  rawSymbol: string,
  forceRefresh = false
): Promise<{
  symbol: string;
  companyName: string;
  keyPeople: CorporatePersonProfile[];
  interlockCount: number;
  updatedAt: string;
}> {
  const bundle = await discoverTickerIntelligence(rawSymbol, forceRefresh);
  const interlockCount = bundle.keyPeople.reduce(
    (acc, p) => acc + (p.interlockingCompanies?.length || 0),
    0
  );
  return {
    symbol: bundle.symbol,
    companyName: bundle.companyName,
    keyPeople: bundle.keyPeople,
    interlockCount,
    updatedAt: bundle.researchedAt
  };
}
