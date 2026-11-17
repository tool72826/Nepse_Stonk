import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, getFirestore, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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
