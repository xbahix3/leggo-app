/** Origin Private File System helpers (where prepared audio lives). */
export async function opfsDir(): Promise<FileSystemDirectoryHandle> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle('proof', { create: true });
}

export async function writeFile(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<void> {
  const dir = await opfsDir();
  const fh = await dir.getFileHandle(name, { create: true });
  const ws = await fh.createWritable();
  await ws.write(bytes);
  await ws.close();
}

export async function readFile(name: string): Promise<File | null> {
  try {
    const dir = await opfsDir();
    return await (await dir.getFileHandle(name)).getFile();
  } catch {
    return null;
  }
}

export async function clearDir(): Promise<void> {
  const root = await navigator.storage.getDirectory();
  await root.removeEntry('proof', { recursive: true }).catch(() => undefined);
}
