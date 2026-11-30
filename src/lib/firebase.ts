// Firebase: the same project as peakchess.tech ("chessmove"), so accounts, PLO, the leaderboard,
// match history and synced settings are shared between the website and the app.
// The config comes from .env (EXPO_PUBLIC_FIREBASE_*, see .env.example), which is not committed.
// Expo bakes these values into the app when it is built; firestore.rules in the website repo
// decides who can read and write what.
import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, initializeAuth, type Auth } from "firebase/auth";
import * as authRN from "firebase/auth";
import { getFirestore, initializeFirestore, type Firestore } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "",
};
if (!firebaseConfig.apiKey) console.warn("[firebase] EXPO_PUBLIC_FIREBASE_API_KEY is missing: copy .env.example to .env and fill it in");

const fresh = !getApps().length;
export const app = fresh ? initializeApp(firebaseConfig) : getApp();

// getReactNativePersistence only exists in firebase/auth's React Native build (Metro picks it).
const rnPersistence = (authRN as unknown as { getReactNativePersistence: (s: unknown) => unknown }).getReactNativePersistence;

// Sign-ins survive app restarts (AsyncStorage), like the website's browser storage.
export const auth: Auth = fresh
  ? initializeAuth(app, { persistence: rnPersistence(AsyncStorage) as never })
  : getAuth(app);

// Long polling: Firestore's streaming transport is unreliable in React Native.
export const db: Firestore = fresh ? initializeFirestore(app, { experimentalForceLongPolling: true }) : getFirestore(app);

// null = not known yet. Set by AuthProvider.
let online: boolean | null = null;
export function setFirebaseOnline(v: boolean) {
  online = v;
}
/** false only when we know Firebase can't be reached. */
export function firebaseOnline(): boolean {
  return online !== false;
}

export class FirebaseOffline extends Error {
  code = "offline";
  constructor() {
    super("Accounts are offline right now.");
    this.name = "FirebaseOffline";
  }
}

export function assertOnline(): void {
  if (online === false) throw new FirebaseOffline();
}

/** The website pings its local emulators here; the app always uses the live project. */
export async function firebaseReachable(): Promise<boolean> {
  return true;
}

/** Rejects after `ms` so a call against an unreachable backend never hangs a screen forever. */
export function withTimeout<T>(p: Promise<T>, ms = 8000, what = "request"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out: ${what}`)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}
