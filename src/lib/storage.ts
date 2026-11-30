// The website keeps small things in localStorage (settings, linked accounts, run bests, XP), and the
// shared code in this folder still calls localStorage. On the phone that is this: an in-memory copy
// filled from AsyncStorage once at startup (index.ts waits for it) and written back on every change.
// Same keys as the website ("chessmove.*").
import AsyncStorage from "@react-native-async-storage/async-storage";

const mem = new Map<string, string>();

export const storage = {
  getItem(key: string): string | null {
    return mem.has(key) ? mem.get(key)! : null;
  },
  setItem(key: string, value: string) {
    mem.set(key, String(value));
    AsyncStorage.setItem(key, String(value)).catch(() => undefined);
  },
  removeItem(key: string) {
    mem.delete(key);
    AsyncStorage.removeItem(key).catch(() => undefined);
  },
};

/** Loads what was saved last time and installs `localStorage`. Call before anything else is imported. */
export async function hydrateStorage(): Promise<void> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith("chessmove."));
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [k, v] of pairs) if (v != null) mem.set(k, v);
  } catch {
    /* first run, or storage unavailable: start empty */
  }
  (globalThis as unknown as { localStorage: typeof storage }).localStorage = storage;
}
