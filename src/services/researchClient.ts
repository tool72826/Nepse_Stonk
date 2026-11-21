import type {
  AgmVideoSummary,
  CompanyDossier,
  CorporatePersonProfile,
  CorporatePublication,
  MarketNewsFeedPayload,
  VettedVideoBriefing
} from '../types/researchAndStrategy';
import {
  auth,
  readDossierFromFirestoreCache,
  readNewsFromFirestoreCache,
  readVettedMediaFromFirestoreCache,
  syncDossierToFirestoreCache,
  syncNewsToFirestoreCache,
  syncVettedMediaToFirestoreCache
} from '../lib/firebase';

export async function fetchCompanyDossier(
  symbol: string,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<CompanyDossier> {
  const sym = symbol.trim().toUpperCase();
  const forceRefresh = Boolean(options?.forceRefresh);

  if (!forceRefresh) {
    const cloudCached = await readDossierFromFirestoreCache(sym);
    if (cloudCached && cloudCached.futureProjects.length > 0) {
      try {
        const res = await fetch(`/api/research/dossier/${encodeURIComponent(sym)}`, {
          signal: options?.signal
        });
        if (res.ok) {
          const fresh = (await res.json()) as CompanyDossier;
          if (auth.currentUser?.emailVerified) {
            void syncDossierToFirestoreCache(fresh).catch(() => {});
          }
          return fresh;
        }
      } catch {
        return cloudCached;
      }
    }
  }

  const res = await fetch(
    `/api/research/dossier/${encodeURIComponent(sym)}${forceRefresh ? '?refresh=true' : ''}`,
    { signal: options?.signal }
  );
  if (!res.ok) {
    throw new Error(`Company dossier request failed (${res.status})`);
  }
  const dossier = (await res.json()) as CompanyDossier;

  if (auth.currentUser?.emailVerified) {
    void syncDossierToFirestoreCache(dossier).catch(() => {});
  }
  return dossier;
}

export async function fetchMarketNewsFeed(options?: {
  symbol?: string;
  forceRefresh?: boolean;
  signal?: AbortSignal;
}): Promise<MarketNewsFeedPayload> {
  const params = new URLSearchParams();
  if (options?.symbol) params.set('symbol', options.symbol.trim().toUpperCase());
  if (options?.forceRefresh) params.set('refresh', 'true');

  const qs = params.toString();
  try {
    const res = await fetch(`/api/news/feed${qs ? `?${qs}` : ''}`, {
      signal: options?.signal
    });
    if (!res.ok) {
      throw new Error(`News feed request failed (${res.status})`);
    }
    const payload = (await res.json()) as MarketNewsFeedPayload;
    const normalized: MarketNewsFeedPayload = {
      researchedAt: payload.researchedAt || new Date().toISOString(),
      isWebGrounded: Boolean(payload.isWebGrounded),
      outlets: Array.isArray(payload.outlets) ? payload.outlets : [],
      articles: Array.isArray(payload.articles) ? payload.articles : [],
      agmBriefings: Array.isArray(payload.agmBriefings) ? payload.agmBriefings : [],
      vettedVideos: Array.isArray(payload.vettedVideos) ? payload.vettedVideos : [],
      publications: Array.isArray(payload.publications) ? payload.publications : []
    };

    if (auth.currentUser?.emailVerified) {
      if (normalized.articles.length > 0) {
        void syncNewsToFirestoreCache(normalized.articles).catch(() => {});
      }
      if (
        normalized.agmBriefings.length > 0 ||
        normalized.vettedVideos.length > 0 ||
        normalized.publications.length > 0
      ) {
        void syncVettedMediaToFirestoreCache({
          agmBriefings: normalized.agmBriefings,
          vettedVideos: normalized.vettedVideos,
          publications: normalized.publications
        }).catch(() => {});
      }
    }
    return normalized;
  } catch (err) {
    const [fallbackArticles, fallbackMedia] = await Promise.all([
      readNewsFromFirestoreCache(),
      readVettedMediaFromFirestoreCache()
    ]);
    if (
      fallbackArticles.length > 0 ||
      fallbackMedia.agmBriefings.length > 0 ||
      fallbackMedia.vettedVideos.length > 0 ||
      fallbackMedia.publications.length > 0
    ) {
      return {
        researchedAt: new Date().toISOString(),
        isWebGrounded: true,
        outlets: Array.from(new Set(fallbackArticles.map((a) => a.outletName))),
        articles: fallbackArticles,
        agmBriefings: fallbackMedia.agmBriefings,
        vettedVideos: fallbackMedia.vettedVideos,
        publications: fallbackMedia.publications
      };
    }
    throw err;
  }
}

export async function vetTickerMedia(
  symbol: string,
  refresh = true
): Promise<{
  symbol: string;
  companyName: string;
  researchedAt: string;
  isWebGrounded: boolean;
  agmBriefings: AgmVideoSummary[];
  vettedVideos: VettedVideoBriefing[];
  publications: CorporatePublication[];
  keyPeople: CorporatePersonProfile[];
}> {
  const sym = symbol.trim().toUpperCase();
  const res = await fetch('/api/research/vet-media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symbol: sym, refresh })
  });
  if (!res.ok) {
    throw new Error(`Media vetting request failed (${res.status})`);
  }
  const data = await res.json();
  if (auth.currentUser?.emailVerified) {
    void syncVettedMediaToFirestoreCache({
      agmBriefings: data.agmBriefings,
      vettedVideos: data.vettedVideos,
      publications: data.publications
    }).catch(() => {});
  }
  return data;
}

export async function fetchCorporatePeople(
  symbol: string,
  forceRefresh = false
): Promise<{
  symbol: string;
  companyName: string;
  keyPeople: CorporatePersonProfile[];
  interlockCount: number;
  updatedAt: string;
}> {
  const sym = symbol.trim().toUpperCase();
  const res = await fetch(
    `/api/research/people/${encodeURIComponent(sym)}${forceRefresh ? '?refresh=true' : ''}`
  );
  if (!res.ok) {
    throw new Error(`Corporate people request failed (${res.status})`);
  }
  return res.json();
}
