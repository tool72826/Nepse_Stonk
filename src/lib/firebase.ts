import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AgmVideoSummary,
  CompanyDossier,
  CorporatePersonProfile,
  CorporatePublication,
  EditorialNewsArticle,
  StrategyBlueprint,
  VettedVideoBriefing,
  WalkForwardResultPayload,
  BacktestResultPayload
} from '../types/researchAndStrategy';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeAuthUser(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogleWorkspace(): Promise<User | null> {
  const provider = new GoogleAuthProvider();
  const result = await signInWithPopup(auth, provider);
  if (result.user?.emailVerified) {
    await ensureUserWorkspaceDoc(result.user.uid);
  }
  return result.user;
}

export async function signOutWorkspace(): Promise<void> {
  await signOut(auth);
}

function sanitizeDocId(raw: string, fallback = 'doc_1'): string {
  const clean = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return clean || fallback;
}

async function ensureUserWorkspaceDoc(uid: string, listName = 'Active NEPSE Tray'): Promise<void> {
  const cleanName = String(listName || 'Active NEPSE Tray').trim().slice(0, 80) || 'Active NEPSE Tray';
  const workspacePath = `users/${uid}`;
  const workspaceRef = doc(db, 'users', uid);
  try {
    const existingWs = await getDoc(workspaceRef);
    if (!existingWs.exists()) {
      await setDoc(workspaceRef, {
        ownerId: uid,
        activeWatchlistName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }
}

export async function syncWatchlistToCloud(symbols: string[], listName = 'Active NEPSE Tray'): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const cleanSymbols = Array.from(
    new Set(symbols.map((s) => String(s || '').trim().toUpperCase()).filter((s) => s.length >= 1 && s.length <= 16))
  ).slice(0, 100);
  const cleanName = String(listName || 'Active NEPSE Tray').trim().slice(0, 64) || 'Active NEPSE Tray';
  const uid = user.uid;

  const workspacePath = `users/${uid}`;
  const workspaceRef = doc(db, 'users', uid);
  try {
    const existingWs = await getDoc(workspaceRef);
    if (!existingWs.exists()) {
      await setDoc(workspaceRef, {
        ownerId: uid,
        activeWatchlistName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(workspaceRef, {
        activeWatchlistName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
  }

  const watchlistPath = `users/${uid}/watchlists/primary`;
  const watchlistRef = doc(db, 'users', uid, 'watchlists', 'primary');
  try {
    const existingWl = await getDoc(watchlistRef);
    if (!existingWl.exists()) {
      await setDoc(watchlistRef, {
        ownerId: uid,
        workspaceId: uid,
        name: cleanName,
        symbols: cleanSymbols,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(watchlistRef, {
        name: cleanName,
        symbols: cleanSymbols,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, watchlistPath);
  }
}

// --- Firestore Company Dossier & News Cache ---

export async function readDossierFromFirestoreCache(symbol: string): Promise<CompanyDossier | null> {
  const sym = sanitizeDocId(symbol.toUpperCase());
  const docPath = `tickerDossiers/${sym}`;
  try {
    const snap = await getDoc(doc(db, 'tickerDossiers', sym));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      symbol: d.symbol,
      companyName: d.companyName,
      sector: d.sector,
      researchedAt: d.researchedAt,
      isWebGrounded: true,
      groundingOutlets: Array.isArray(d.groundingOutlets) ? d.groundingOutlets : [],
      currentSituation: d.currentSituation,
      futureProjects: Array.isArray(d.futureProjects) ? d.futureProjects : [],
      companyNews: [],
      agmBriefings: Array.isArray(d.agmBriefings) ? d.agmBriefings : [],
      vettedVideos: Array.isArray(d.vettedVideos) ? d.vettedVideos : [],
      publications: Array.isArray(d.publications) ? d.publications : [],
      keyPeople: Array.isArray(d.keyPeople) ? d.keyPeople : [],
    } as CompanyDossier;
  } catch (error) {
    // Non-blocking fallback when unauthenticated or rules reject missing cache
    console.debug(`[FirestoreCache] Read skipped for ${docPath}:`, error);
    return null;
  }
}

export async function syncDossierToFirestoreCache(dossier: CompanyDossier): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const sym = sanitizeDocId(dossier.symbol.toUpperCase());
  const docPath = `tickerDossiers/${sym}`;
  const ref = doc(db, 'tickerDossiers', sym);
  const safePeople: CorporatePersonProfile[] = (dossier.keyPeople || []).slice(0, 25).map((p, idx) => ({
    id: sanitizeDocId(p.id || `person_${sym}_${idx}`),
    fullName: String(p.fullName || 'Board Representative').slice(0, 100),
    roleTitle: String(p.roleTitle || 'Director').slice(0, 100),
    category: p.category === 'EXECUTIVE' || p.category === 'PROMOTER' ? p.category : 'BOARD',
    tenureLabel: String(p.tenureLabel || 'Current Term').slice(0, 60),
    ownershipPct: typeof p.ownershipPct === 'number' && Number.isFinite(p.ownershipPct) ? p.ownershipPct : null,
    backgroundSummary: String(p.backgroundSummary || '').slice(0, 600),
    governanceNote: String(p.governanceNote || '').slice(0, 400),
    interlockingCompanies: (p.interlockingCompanies || []).slice(0, 12).map((link) => ({
      symbol: String(link.symbol || '').slice(0, 20),
      companyName: String(link.companyName || '').slice(0, 120),
      role: String(link.role || '').slice(0, 80),
    })),
  }));

  const payload = {
    symbol: sym,
    companyName: String(dossier.companyName || sym).slice(0, 140),
    sector: String(dossier.sector || 'NEPSE').slice(0, 80),
    visibility: 'public',
    updatedBy: user.uid,
    researchedAt: String(dossier.researchedAt || new Date().toISOString()).slice(0, 64),
    currentSituation: dossier.currentSituation,
    futureProjects: (dossier.futureProjects || []).slice(0, 15),
    groundingOutlets: (dossier.groundingOutlets || []).map((o) => String(o).slice(0, 80)).slice(0, 20),
    agmBriefings: (dossier.agmBriefings || []).slice(0, 10),
    vettedVideos: (dossier.vettedVideos || []).slice(0, 15),
    publications: (dossier.publications || []).slice(0, 20),
    keyPeople: safePeople,
  };

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        companyName: payload.companyName,
        sector: payload.sector,
        updatedBy: payload.updatedBy,
        researchedAt: payload.researchedAt,
        currentSituation: payload.currentSituation,
        futureProjects: payload.futureProjects,
        groundingOutlets: payload.groundingOutlets,
        agmBriefings: payload.agmBriefings,
        vettedVideos: payload.vettedVideos,
        publications: payload.publications,
        keyPeople: payload.keyPeople,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function readNewsFromFirestoreCache(): Promise<EditorialNewsArticle[]> {
  const pathStr = 'marketNews';
  try {
    const q = query(
      collection(db, pathStr),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: data.articleId || d.id,
        title: data.title,
        summary: data.summary,
        outletName: data.outletName,
        category: data.category,
        sentiment: data.sentiment,
        publishedAt: data.publishedAt,
        symbols: Array.isArray(data.symbols) ? data.symbols : [],
        bodyParagraphs: Array.isArray(data.bodyParagraphs) ? data.bodyParagraphs : [],
        takeaways: Array.isArray(data.takeaways) ? data.takeaways : []
      } as EditorialNewsArticle;
    });
  } catch (error) {
    console.debug('[FirestoreCache] News cache read skipped:', error);
    return [];
  }
}

export async function syncNewsToFirestoreCache(articles: EditorialNewsArticle[]): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || articles.length === 0) return;

  for (const art of articles.slice(0, 8)) {
    const artId = sanitizeDocId(art.id, `news_${Date.now()}`);
    const docPath = `marketNews/${artId}`;
    const ref = doc(db, 'marketNews', artId);
    try {
      const existingSnap = await getDoc(ref);
      const base = {
        articleId: artId,
        title: String(art.title).slice(0, 240),
        summary: String(art.summary).slice(0, 1200),
        outletName: String(art.outletName).slice(0, 80),
        category: String(art.category).slice(0, 40),
        sentiment: art.sentiment,
        publishedAt: String(art.publishedAt).slice(0, 40),
        visibility: 'public',
        updatedBy: user.uid,
        symbols: (art.symbols || []).map((s) => String(s).slice(0, 20)).slice(0, 20),
        bodyParagraphs: (art.bodyParagraphs || []).map((p) => String(p).slice(0, 3000)).slice(0, 20),
        takeaways: (art.takeaways || []).map((t) => String(t).slice(0, 400)).slice(0, 10),
      };
      if (!existingSnap.exists()) {
        await setDoc(ref, {
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          title: base.title,
          summary: base.summary,
          outletName: base.outletName,
          category: base.category,
          sentiment: base.sentiment,
          publishedAt: base.publishedAt,
          updatedBy: base.updatedBy,
          symbols: base.symbols,
          bodyParagraphs: base.bodyParagraphs,
          takeaways: base.takeaways,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }
}

export async function readVettedMediaFromFirestoreCache(): Promise<{
  agmBriefings: AgmVideoSummary[];
  vettedVideos: VettedVideoBriefing[];
  publications: CorporatePublication[];
}> {
  const pathStr = 'vettedMedia';
  try {
    const q = query(
      collection(db, pathStr),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const snap = await getDocs(q);
    const agmBriefings: AgmVideoSummary[] = [];
    const vettedVideos: VettedVideoBriefing[] = [];
    const publications: CorporatePublication[] = [];

    for (const d of snap.docs) {
      const data = d.data();
      const payload = (data.payload || {}) as Record<string, any>;
      if (data.mediaType === 'AGM_VIDEO') {
        agmBriefings.push({
          id: data.mediaId || d.id,
          symbol: String(payload.symbol || data.symbols?.[0] || 'NEPSE'),
          companyName: String(payload.companyName || data.title),
          title: data.title,
          fiscalYear: String(payload.fiscalYear || ''),
          meetingDate: data.publishedAt,
          videoId: data.videoId ? String(data.videoId) : null,
          channelName: data.channelOrIssuer,
          durationLabel: String(payload.durationLabel || 'Recorded Session'),
          isEmbedVerified: Boolean(payload.isEmbedVerified && data.videoId),
          embedCheckNote: String(payload.embedCheckNote || ''),
          summaryText: String(payload.summaryText || ''),
          keyResolutions: Array.isArray(payload.keyResolutions) ? payload.keyResolutions : (data.summaryBullets || []),
          dividendAndCapital: Array.isArray(payload.dividendAndCapital) ? payload.dividendAndCapital : [],
          managementQaHighlights: Array.isArray(payload.managementQaHighlights) ? payload.managementQaHighlights : [],
          operationalOutlook: Array.isArray(payload.operationalOutlook) ? payload.operationalOutlook : [],
          sourceLabel: String(payload.sourceLabel || data.channelOrIssuer)
        });
      } else if (data.mediaType === 'VETTED_YOUTUBE') {
        vettedVideos.push({
          id: data.mediaId || d.id,
          title: data.title,
          channelName: data.channelOrIssuer,
          channelTier: payload.channelTier || 'Independent Analyst',
          publishedAt: data.publishedAt,
          videoId: data.videoId ? String(data.videoId) : null,
          durationLabel: String(payload.durationLabel || 'Video Briefing'),
          symbols: Array.isArray(data.symbols) ? data.symbols : [],
          isEmbedVerified: Boolean(payload.isEmbedVerified && data.videoId),
          embedCheckNote: String(payload.embedCheckNote || ''),
          verdict: data.verdict,
          trustScore: Number(data.trustScore || 0),
          vettingRationale: String(payload.vettingRationale || ''),
          summaryBullets: Array.isArray(data.summaryBullets) ? data.summaryBullets : [],
          claimChecks: Array.isArray(payload.claimChecks) ? payload.claimChecks : [],
          corroboratingNotices: Array.isArray(payload.corroboratingNotices) ? payload.corroboratingNotices : []
        });
      } else if (data.mediaType === 'PUBLICATION') {
        publications.push({
          id: data.mediaId || d.id,
          kind: payload.kind || 'OFFICIAL_NOTICE',
          issuerOrOutlet: data.channelOrIssuer,
          publishedAt: data.publishedAt,
          referenceCode: String(payload.referenceCode || ''),
          title: data.title,
          summary: String(payload.summary || ''),
          bulletPoints: Array.isArray(data.summaryBullets) ? data.summaryBullets : [],
          fullTextParagraphs: Array.isArray(payload.fullTextParagraphs) ? payload.fullTextParagraphs : [],
          symbols: Array.isArray(data.symbols) ? data.symbols : []
        });
      }
    }
    return { agmBriefings, vettedVideos, publications };
  } catch (error) {
    console.debug('[FirestoreCache] Vetted media read skipped:', error);
    return { agmBriefings: [], vettedVideos: [], publications: [] };
  }
}

export async function syncVettedMediaToFirestoreCache(params: {
  agmBriefings?: AgmVideoSummary[];
  vettedVideos?: VettedVideoBriefing[];
  publications?: CorporatePublication[];
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  type SyncRecord = {
    mediaId: string;
    mediaType: 'AGM_VIDEO' | 'VETTED_YOUTUBE' | 'PUBLICATION';
    title: string;
    channelOrIssuer: string;
    publishedAt: string;
    videoId: string;
    trustScore: number;
    verdict: 'VERIFIED' | 'PARTIALLY_CORROBORATED' | 'NEEDS_CAUTION' | 'UNVERIFIED_RUMOR';
    symbols: string[];
    summaryBullets: string[];
    payload: Record<string, unknown>;
  };

  const queue: SyncRecord[] = [];

  for (const agm of (params.agmBriefings || []).slice(0, 4)) {
    queue.push({
      mediaId: sanitizeDocId(agm.id, `agm_${Date.now()}`),
      mediaType: 'AGM_VIDEO',
      title: String(agm.title).slice(0, 240),
      channelOrIssuer: String(agm.channelName || agm.sourceLabel || 'Company AGM').slice(0, 100),
      publishedAt: String(agm.meetingDate || agm.fiscalYear || 'Recent').slice(0, 48),
      videoId: agm.videoId ? String(agm.videoId).slice(0, 16) : '',
      trustScore: agm.isEmbedVerified ? 92 : 85,
      verdict: 'VERIFIED',
      symbols: [String(agm.symbol || 'NEPSE').slice(0, 20)],
      summaryBullets: [...(agm.keyResolutions || []), ...(agm.dividendAndCapital || [])]
        .map((s) => String(s).slice(0, 600))
        .slice(0, 16),
      payload: {
        symbol: agm.symbol,
        companyName: agm.companyName,
        fiscalYear: agm.fiscalYear,
        durationLabel: agm.durationLabel,
        isEmbedVerified: agm.isEmbedVerified,
        embedCheckNote: agm.embedCheckNote,
        summaryText: String(agm.summaryText || '').slice(0, 2000),
        keyResolutions: (agm.keyResolutions || []).slice(0, 8),
        dividendAndCapital: (agm.dividendAndCapital || []).slice(0, 8),
        managementQaHighlights: (agm.managementQaHighlights || []).slice(0, 8),
        operationalOutlook: (agm.operationalOutlook || []).slice(0, 8),
        sourceLabel: agm.sourceLabel
      }
    });
  }

  for (const vid of (params.vettedVideos || []).slice(0, 4)) {
    queue.push({
      mediaId: sanitizeDocId(vid.id, `vid_${Date.now()}`),
      mediaType: 'VETTED_YOUTUBE',
      title: String(vid.title).slice(0, 240),
      channelOrIssuer: String(vid.channelName || 'Financial Media').slice(0, 100),
      publishedAt: String(vid.publishedAt || 'Recent').slice(0, 48),
      videoId: vid.videoId ? String(vid.videoId).slice(0, 16) : '',
      trustScore: Math.max(0, Math.min(100, Math.round(vid.trustScore || 0))),
      verdict: vid.verdict,
      symbols: (vid.symbols || []).map((s) => String(s).slice(0, 20)).slice(0, 20),
      summaryBullets: (vid.summaryBullets || []).map((s) => String(s).slice(0, 600)).slice(0, 16),
      payload: {
        channelTier: vid.channelTier,
        durationLabel: vid.durationLabel,
        isEmbedVerified: vid.isEmbedVerified,
        embedCheckNote: vid.embedCheckNote,
        vettingRationale: String(vid.vettingRationale || '').slice(0, 1000),
        claimChecks: (vid.claimChecks || []).slice(0, 8),
        corroboratingNotices: (vid.corroboratingNotices || []).slice(0, 8)
      }
    });
  }

  for (const pub of (params.publications || []).slice(0, 4)) {
    queue.push({
      mediaId: sanitizeDocId(pub.id, `pub_${Date.now()}`),
      mediaType: 'PUBLICATION',
      title: String(pub.title).slice(0, 240),
      channelOrIssuer: String(pub.issuerOrOutlet || 'NEPSE Official').slice(0, 100),
      publishedAt: String(pub.publishedAt || 'Recent').slice(0, 48),
      videoId: '',
      trustScore: pub.kind === 'OFFICIAL_NOTICE' || pub.kind === 'REGULATORY_CIRCULAR' ? 96 : 88,
      verdict: 'VERIFIED',
      symbols: (pub.symbols || []).map((s) => String(s).slice(0, 20)).slice(0, 20),
      summaryBullets: (pub.bulletPoints || []).map((s) => String(s).slice(0, 600)).slice(0, 16),
      payload: {
        kind: pub.kind,
        referenceCode: pub.referenceCode,
        summary: String(pub.summary || '').slice(0, 1200),
        fullTextParagraphs: (pub.fullTextParagraphs || []).slice(0, 12)
      }
    });
  }

  for (const rec of queue.slice(0, 10)) {
    const docPath = `vettedMedia/${rec.mediaId}`;
    const ref = doc(db, 'vettedMedia', rec.mediaId);
    try {
      const existingSnap = await getDoc(ref);
      const base = {
        ...rec,
        visibility: 'public',
        updatedBy: user.uid
      };
      if (!existingSnap.exists()) {
        await setDoc(ref, {
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          mediaType: base.mediaType,
          title: base.title,
          channelOrIssuer: base.channelOrIssuer,
          publishedAt: base.publishedAt,
          videoId: base.videoId,
          trustScore: base.trustScore,
          verdict: base.verdict,
          updatedBy: base.updatedBy,
          symbols: base.symbols,
          summaryBullets: base.summaryBullets,
          payload: base.payload,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, docPath);
    }
  }
}

// --- Strategy Lab Cloud Blueprints & Run Snapshots ---

export async function saveStrategyBlueprintToCloud(blueprint: StrategyBlueprint): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const uid = user.uid;
  await ensureUserWorkspaceDoc(uid);

  const strategyId = sanitizeDocId(blueprint.id || `strat_${blueprint.symbol}_${Date.now()}`);
  const pathStr = `users/${uid}/strategies/${strategyId}`;
  const ref = doc(db, 'users', uid, 'strategies', strategyId);

  const payload = {
    ownerId: uid,
    workspaceId: uid,
    name: String(blueprint.name || 'Custom Strategy').slice(0, 80),
    symbol: String(blueprint.symbol || 'NABIL').toUpperCase().slice(0, 20),
    adjustmentMode: blueprint.adjustmentMode,
    entryCombinator: blueprint.entryCombinator,
    exitCombinator: blueprint.exitCombinator,
    entryRules: (blueprint.entryRules || []).slice(0, 12),
    exitRules: (blueprint.exitRules || []).slice(0, 12),
    riskConfig: blueprint.riskConfig,
  };

  try {
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: payload.name,
        symbol: payload.symbol,
        adjustmentMode: payload.adjustmentMode,
        entryCombinator: payload.entryCombinator,
        exitCombinator: payload.exitCombinator,
        entryRules: payload.entryRules,
        exitRules: payload.exitRules,
        riskConfig: payload.riskConfig,
        updatedAt: serverTimestamp(),
      });
    }
    return strategyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pathStr);
  }
}

export async function loadStrategyBlueprintsFromCloud(): Promise<StrategyBlueprint[]> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];

  const pathStr = `users/${user.uid}/strategies`;
  try {
    const q = query(
      collection(db, 'users', user.uid, 'strategies'),
      where('ownerId', '==', user.uid),
      orderBy('updatedAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: data.name,
        symbol: data.symbol,
        adjustmentMode: data.adjustmentMode || 'adjusted',
        lookbackBars: Number(data.riskConfig?.lookbackBars || 500),
        entryCombinator: data.entryCombinator || 'AND',
        exitCombinator: data.exitCombinator || 'OR',
        entryRules: Array.isArray(data.entryRules) ? data.entryRules : [],
        exitRules: Array.isArray(data.exitRules) ? data.exitRules : [],
        riskConfig: data.riskConfig
      } as StrategyBlueprint;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, pathStr);
  }
}

export async function deleteStrategyBlueprintFromCloud(strategyId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const cleanId = sanitizeDocId(strategyId);
  const pathStr = `users/${user.uid}/strategies/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'strategies', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, pathStr);
  }
}

export async function saveBacktestRunToCloud(params: {
  strategyName: string;
  symbol: string;
  backtest?: BacktestResultPayload | null;
  walkForward?: WalkForwardResultPayload | null;
}): Promise<string | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const uid = user.uid;
  await ensureUserWorkspaceDoc(uid);

  const isWfo = Boolean(params.walkForward);
  const runId = sanitizeDocId(`run_${params.symbol}_${Date.now()}`);
  const pathStr = `users/${uid}/backtestRuns/${runId}`;
  const ref = doc(db, 'users', uid, 'backtestRuns', runId);

  try {
    await setDoc(ref, {
      ownerId: uid,
      workspaceId: uid,
      strategyName: String(params.strategyName || 'Strategy').slice(0, 80),
      symbol: String(params.symbol || 'NABIL').toUpperCase().slice(0, 20),
      mode: isWfo ? 'walk_forward' : 'backtest',
      netReturnPct: isWfo
        ? params.walkForward!.summary.stitchedOosReturnPct
        : params.backtest?.metrics.netReturnPct ?? 0,
      sharpeRatio: isWfo
        ? params.walkForward!.summary.stitchedOosSharpe
        : params.backtest?.metrics.sharpeRatio ?? 0,
      maxDrawdownPct: isWfo
        ? params.walkForward!.summary.stitchedOosMaxDrawdownPct
        : params.backtest?.metrics.maxDrawdownPct ?? 0,
      winRatePct: isWfo
        ? params.walkForward!.summary.foldConsistencyPct
        : params.backtest?.metrics.winRatePct ?? 0,
      wfePct: isWfo ? params.walkForward!.summary.walkForwardEfficiencyPct : 100,
      totalTrades: isWfo
        ? params.walkForward!.summary.totalOosTrades
        : params.backtest?.metrics.totalTrades ?? 0,
      foldsCount: isWfo ? params.walkForward!.foldsCount : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return runId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pathStr);
  }
}
