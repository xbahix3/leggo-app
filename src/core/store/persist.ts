/** Persistent storage (ARCHITECTURE.md §9). Safari grants it by heuristics that favour Home Screen apps. */
export async function requestPersistence(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function storageStatus(): Promise<{ persisted: boolean; usage?: number; quota?: number }> {
  if (typeof navigator === 'undefined' || !navigator.storage) return { persisted: false };
  const persisted = (await navigator.storage.persisted?.()) ?? false;
  const est = await navigator.storage.estimate?.();
  return { persisted, ...(est?.usage !== undefined ? { usage: est.usage } : {}), ...(est?.quota !== undefined ? { quota: est.quota } : {}) };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
