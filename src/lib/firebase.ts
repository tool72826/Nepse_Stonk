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
  CompanyDossier,
  EditorialNewsArticle,
  StrategyBlueprint,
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
      companyNews: []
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
