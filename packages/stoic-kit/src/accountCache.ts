// Copia local da conta no aparelho (AsyncStorage): ver
// accountCacheLogic.ts. Uma copia por app; sair da conta apaga.
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  mergeAccountCache,
  parseAccountCache,
  type StoicAccountCache,
} from "./accountCacheLogic";

export type { StoicAccountCache } from "./accountCacheLogic";
export { mergeAccountCache, parseAccountCache } from "./accountCacheLogic";

const cacheKey = (appId: string) => `@stoic/account-cache/${appId}`;

export async function readAccountCache(
  appId: string,
  username: string,
): Promise<StoicAccountCache | null> {
  try {
    return parseAccountCache(
      await AsyncStorage.getItem(cacheKey(appId)),
      username,
    );
  } catch {
    return null;
  }
}

export async function writeAccountCache(
  appId: string,
  cache: StoicAccountCache,
): Promise<void> {
  await AsyncStorage.setItem(cacheKey(appId), JSON.stringify(cache)).catch(
    () => {},
  );
}

export async function clearAccountCache(appId: string): Promise<void> {
  await AsyncStorage.removeItem(cacheKey(appId)).catch(() => {});
}

/** Le, mistura a resposta nova do servidor e guarda de volta. */
export async function updateAccountCache(
  appId: string,
  username: string,
  patch: Parameters<typeof mergeAccountCache>[2],
): Promise<StoicAccountCache> {
  const next = mergeAccountCache(
    await readAccountCache(appId, username),
    username,
    patch,
  );
  await writeAccountCache(appId, next);
  return next;
}
