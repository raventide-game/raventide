import { MAX_SAVE_BYTES, MONTHS_PER_YEAR, SEASONS } from "@raventide/engine";

export interface AutoSaveMeta {
  readonly turn: number;
  readonly year: number;
  readonly monthIndex: number;
  readonly season: string;
  readonly mapId: string;
  readonly mapFingerprint?: string;
  readonly savedAt: number;
}

export interface StoredAutoSave {
  readonly bytes: Uint8Array;
  readonly meta: AutoSaveMeta;
  readonly mapJson?: string | undefined;
}

const DB_NAME = "raventide-saves";
const DB_VERSION = 1;
const STORE_NAME = "autosaves";
const LATEST_KEY = "latest";

function isValidAutoSaveMeta(meta: unknown): meta is AutoSaveMeta {
  if (!meta || typeof meta !== "object") return false;
  const m = meta as Record<string, unknown>;
  return (
    typeof m.turn === "number" &&
    Number.isSafeInteger(m.turn) &&
    m.turn >= 1 &&
    typeof m.year === "number" &&
    Number.isSafeInteger(m.year) &&
    typeof m.monthIndex === "number" &&
    Number.isSafeInteger(m.monthIndex) &&
    m.monthIndex >= 0 &&
    m.monthIndex < MONTHS_PER_YEAR &&
    typeof m.season === "string" &&
    (SEASONS as readonly string[]).includes(m.season) &&
    typeof m.mapId === "string" &&
    m.mapId.length > 0 &&
    (m.mapFingerprint === undefined ||
      (typeof m.mapFingerprint === "string" && m.mapFingerprint.length > 0)) &&
    typeof m.savedAt === "number" &&
    Number.isFinite(m.savedAt)
  );
}

function openSaveDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"));
    req.onblocked = () => reject(new Error("IndexedDB open blocked"));
  });
}

export async function writeAutoSave(
  bytes: Uint8Array,
  meta: AutoSaveMeta,
  mapJson: string
): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openSaveDb();
    if (!db) return false;
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ bytes: copy, meta, mapJson }, LATEST_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB auto-save write failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB auto-save transaction aborted"));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export async function readAutoSave(): Promise<StoredAutoSave | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openSaveDb();
    if (!db) return null;
    return await new Promise<StoredAutoSave | null>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(LATEST_KEY);
      req.onsuccess = () => {
        const val = req.result as { bytes?: unknown; meta?: unknown; mapJson?: unknown } | undefined;
        if (
          val &&
          val.bytes instanceof Uint8Array &&
          isValidAutoSaveMeta(val.meta) &&
          (val.mapJson === undefined || typeof val.mapJson === "string")
        ) {
          resolve({ bytes: val.bytes, meta: val.meta, mapJson: val.mapJson });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error ?? new Error("IndexedDB auto-save read failed"));
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB auto-save read transaction failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB auto-save read transaction aborted"));
    });
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function clearAutoSave(): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openSaveDb();
    if (!db) return true;
    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(LATEST_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB auto-save clear failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB auto-save clear aborted"));
    });
    return true;
  } catch {
    return false;
  } finally {
    db?.close();
  }
}

export function downloadSaveBytes(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readUploadedFileBytes(file: File): Promise<Uint8Array> {
  if (file.size > MAX_SAVE_BYTES) {
    throw new RangeError(
      `Save file exceeds maximum allowed size (${file.size} > ${MAX_SAVE_BYTES} bytes)`
    );
  }
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}
