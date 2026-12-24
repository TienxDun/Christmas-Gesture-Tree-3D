// Pure memory normalization helpers + IndexedDB persistence (zero Three.js dependencies)

export const WISH_PRESETS = [
  "Giáng sinh an lành và thật nhiều niềm vui!",
  "Cảm ơn vì đã đồng hành cùng nhau suốt một năm.",
  "Chúc năm mới bình an, rực rỡ và may mắn!",
  "Mãi giữ nụ cười thật tươi và trái tim ấm áp nhé.",
  "Một kỷ niệm nhỏ nhưng rất đáng nhớ của tụi mình.",
  "Mong mọi điều ước nhỏ mùa đông này đều thành sự thật.",
];

export const MAX_TITLE_LEN = 48;
export const MAX_DATE_LEN = 24;
export const MAX_WISH_LEN = 180;

const DB_NAME = "christmas-tree-memories";
const DB_VERSION = 1;
const STORE_NAME = "album";
const STATE_KEY = "state";

export function formatDateInputToDisplay(isoDate) {
  if (typeof isoDate !== "string") return "";
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return `${m[3]}.${m[2]}.${m[1]}`;
}

export function parseDisplayDateToInput(displayDate) {
  if (typeof displayDate !== "string") return "";
  const m = displayDate.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!m) return "";
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return "";
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function formatTimestampToDisplay(ms) {
  const ts = typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? ms : Date.now();
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, "0")}.${String(now.getMonth() + 1).padStart(2, "0")}.${now.getFullYear()}`;
  }
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
}

function clampText(value, maxLen) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function sanitizeMemory(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = typeof raw.id === "string" && raw.id.trim()
    ? raw.id.trim()
    : `mem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const out = {
    id,
    title: clampText(raw.title, MAX_TITLE_LEN) || "Kỷ niệm Giáng sinh",
    date: clampText(raw.date, MAX_DATE_LEN),
    wish: clampText(raw.wish, MAX_WISH_LEN),
    isUser: Boolean(raw.isUser || raw.imageDataUrl),
  };
  if (typeof raw.imageDataUrl === "string" && raw.imageDataUrl.startsWith("data:image/")) {
    out.imageDataUrl = raw.imageDataUrl;
  }
  if (typeof raw.scene === "string" && raw.scene) {
    out.scene = raw.scene;
  }
  if (Array.isArray(raw.palette) && raw.palette.length >= 2) {
    out.palette = raw.palette.slice(0, 6);
  }
  return out;
}

export function serializeMemories(memories) {
  if (!Array.isArray(memories)) return [];
  return memories.map((m) => sanitizeMemory(m)).filter(Boolean);
}

export function buildVisibleMemories(allMemories, hideDefaults) {
  if (!Array.isArray(allMemories) || allMemories.length === 0) return [];
  if (!hideDefaults) return allMemories;
  const userOnly = allMemories.filter((m) => m && m.isUser);
  return userOnly.length > 0 ? userOnly : allMemories;
}

export function dataUrlToImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không thể đọc dữ liệu ảnh đã lưu."));
    img.src = dataUrl;
  });
}

function openAlbumDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB không khả dụng."));
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error("Không mở được IndexedDB."));
    } catch (err) {
      reject(err);
    }
  });
}

export async function loadSavedAlbum() {
  let db;
  try {
    db = await openAlbumDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (!val || !Array.isArray(val.memories) || val.memories.length === 0) {
          resolve(null);
          return;
        }
        resolve({
          memories: serializeMemories(val.memories),
          hideDefaults: Boolean(val.hideDefaults),
          hideDefaultsTouched: Boolean(val.hideDefaultsTouched),
        });
      };
      req.onerror = () => reject(req.error || new Error("Không đọc được album."));
    });
  } catch {
    return null;
  } finally {
    if (db) db.close();
  }
}

export async function saveAlbumState({ memories, hideDefaults, hideDefaultsTouched = false }) {
  let db;
  try {
    db = await openAlbumDb();
    const payload = {
      memories: serializeMemories(memories),
      hideDefaults: Boolean(hideDefaults),
      hideDefaultsTouched: Boolean(hideDefaultsTouched),
      updatedAt: Date.now(),
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(payload, STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Không lưu được album."));
    });
    return true;
  } catch {
    return false;
  } finally {
    if (db) db.close();
  }
}

export async function clearSavedAlbum() {
  let db;
  try {
    db = await openAlbumDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(STATE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error("Không xóa được album."));
    });
    return true;
  } catch {
    return false;
  } finally {
    if (db) db.close();
  }
}
