// Firebase Realtime Database client (live GPS telemetry only — docs/RULES.md)
import { getApp, getApps, initializeApp } from "firebase/app";
import { getDatabase, onValue, ref, set } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId
);

export function getFirebaseDb() {
  if (!isFirebaseConfigured || typeof window === "undefined") return null;
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getDatabase(app);
}

/** Subscribe to the whole /live_buses node. Returns unsubscribe. */
export function subscribeFirebaseLiveBuses(onData, onError) {
  const db = getFirebaseDb();
  if (!db) {
    onError?.(new Error("Firebase is not configured"));
    return () => {};
  }
  const liveRef = ref(db, "live_buses");
  return onValue(
    liveRef,
    (snapshot) => onData(snapshot.val() || {}),
    (error) => onError?.(error)
  );
}

/** Direct RTDB write (fallback when the secure server writer is unavailable). */
export async function directWriteLiveBus(busId, payload) {
  const db = getFirebaseDb();
  if (!db) throw new Error("Firebase Realtime Database is not configured.");
  await set(ref(db, `live_buses/${busId}`), payload);
}
