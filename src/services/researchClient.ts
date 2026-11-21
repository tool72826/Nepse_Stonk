import type {
  CompanyDossier,
  EditorialNewsArticle
} from '../types/researchAndStrategy';
import {
  auth,
  readDossierFromFirestoreCache,
  readNewsFromFirestoreCache,
  syncDossierToFirestoreCache,
  syncNewsToFirestoreCache
} from '../lib/firebase';

export async function fetchCompanyDossier(
  symbol: string,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<CompanyDossier> {
  const sym = symbol.trim().toUpperCase();
  const forceRefresh = Boolean(options?.forceRefresh);

  // 1. Check browser Firestore cache first when not force-refreshing
  if (!forceRefresh) {
    const cloudCached = await readDossierFromFirestoreCache(sym);
    if (cloudCached && cloudCached.futureProjects.length > 0) {
      // Trigger non-blocking server call only if companyNews is empty so we attach latest disclosures
      const search = forceRefresh ? '?refresh=true' : '';
      try {
        const res = await fetch(`/api/research/dossier/${encodeURIComponent(sym)}${search}`, {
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
}): Promise<{
  researchedAt: string;
  isWebGrounded: boolean;
  outlets: string[];
  articles: EditorialNewsArticle[];
}> {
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
    const payload = await res.json();
    if (auth.currentUser?.emailVerified && Array.isArray(payload.articles)) {
      void syncNewsToFirestoreCache(payload.articles).catch(() => {});
    }
    return payload;
  } catch (err) {
    const fallbackArticles = await readNewsFromFirestoreCache();
    if (fallbackArticles.length > 0) {
      return {
        researchedAt: new Date().toISOString(),
        isWebGrounded: true,
        outlets: Array.from(new Set(fallbackArticles.map((a) => a.outletName))),
        articles: fallbackArticles
      };
    }
    throw err;
  }
}
