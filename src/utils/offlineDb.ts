import type {
  Flashcard,
  OfflineSavedExplanation,
  OfflineSavedImage,
  OfflineSavedPdf,
  OfflineSavedQuiz,
  OfflineSavedSummary,
  OfflineSyncTask,
} from '../types/medai';

const DB_NAME = 'medai_offline_vault_v1';
const DB_VERSION = 1;

export type OfflineStoreName =
  | 'pdfs'
  | 'explanations'
  | 'summaries'
  | 'quizzes'
  | 'images'
  | 'flashcards'
  | 'syncQueue';

const STORE_NAMES: OfflineStoreName[] = [
  'pdfs',
  'explanations',
  'summaries',
  'quizzes',
  'images',
  'flashcards',
  'syncQueue',
];

const memoryFallback: Record<OfflineStoreName, Map<string, unknown>> = {
  pdfs: new Map(),
  explanations: new Map(),
  summaries: new Map(),
  quizzes: new Map(),
  images: new Map(),
  flashcards: new Map(),
  syncQueue: new Map(),
};

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const store of STORE_NAMES) {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store, { keyPath: 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function putRecord<T extends { id: string }>(
  storeName: OfflineStoreName,
  record: T
): Promise<void> {
  memoryFallback[storeName].set(record.id, record);
  if (!hasIndexedDb()) return;
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Memory fallback already updated
  }
}

async function getAllRecords<T>(storeName: OfflineStoreName): Promise<T[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryFallback[storeName].values()) as T[];
  }
  try {
    const db = await openVaultDb();
    const items = await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items;
  } catch {
    return Array.from(memoryFallback[storeName].values()) as T[];
  }
}

async function deleteRecord(storeName: OfflineStoreName, id: string): Promise<void> {
  memoryFallback[storeName].delete(id);
  if (!hasIndexedDb()) return;
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore fallback error
  }
}

async function replaceAllRecords<T extends { id: string }>(
  storeName: OfflineStoreName,
  items: T[]
): Promise<void> {
  memoryFallback[storeName].clear();
  for (const item of items) {
    memoryFallback[storeName].set(item.id, item);
  }
  if (!hasIndexedDb()) return;
  try {
    const db = await openVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback already updated
  }
}

export const offlineDb = {
  // PDFs
  savePdf: (item: OfflineSavedPdf) => putRecord('pdfs', item),
  getPdfs: async () => {
    const list = await getAllRecords<OfflineSavedPdf>('pdfs');
    return list.sort((a, b) => b.savedAt - a.savedAt);
  },
  deletePdf: (id: string) => deleteRecord('pdfs', id),

  // Tutor Explanations
  saveExplanation: (item: OfflineSavedExplanation) => putRecord('explanations', item),
  getExplanations: async () => {
    const list = await getAllRecords<OfflineSavedExplanation>('explanations');
    return list.sort((a, b) => b.savedAt - a.savedAt);
  },
  deleteExplanation: (id: string) => deleteRecord('explanations', id),

  // Lecture Summaries
  saveSummary: (item: OfflineSavedSummary) => putRecord('summaries', item),
  getSummaries: async () => {
    const list = await getAllRecords<OfflineSavedSummary>('summaries');
    return list.sort((a, b) => b.savedAt - a.savedAt);
  },
  deleteSummary: (id: string) => deleteRecord('summaries', id),

  // Saved MCQ Quizzes
  saveQuiz: (item: OfflineSavedQuiz) => putRecord('quizzes', item),
  getQuizzes: async () => {
    const list = await getAllRecords<OfflineSavedQuiz>('quizzes');
    return list.sort((a, b) => b.savedAt - a.savedAt);
  },
  deleteQuiz: (id: string) => deleteRecord('quizzes', id),

  // Saved Medical Images & Illustrations
  saveImage: (item: OfflineSavedImage) => putRecord('images', item),
  getImages: async () => {
    const list = await getAllRecords<OfflineSavedImage>('images');
    return list.sort((a, b) => b.savedAt - a.savedAt);
  },
  deleteImage: (id: string) => deleteRecord('images', id),

  // Flashcards local mirror
  replaceFlashcards: (cards: Flashcard[]) => replaceAllRecords('flashcards', cards),
  saveFlashcard: (card: Flashcard) => putRecord('flashcards', card),
  getFlashcards: async () => {
    const list = await getAllRecords<Flashcard>('flashcards');
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
  deleteFlashcard: (id: string) => deleteRecord('flashcards', id),

  // Sync Queue
  enqueueSync: (task: OfflineSyncTask) => putRecord('syncQueue', task),
  getSyncQueue: async () => {
    const list = await getAllRecords<OfflineSyncTask>('syncQueue');
    return list.sort((a, b) => a.createdAt - b.createdAt);
  },
  deleteSyncTask: (id: string) => deleteRecord('syncQueue', id),
};

export async function urlToDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:')) return url;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error('تعذر تنزيل الصورة للحفظ دون إنترنت.');
  }
  const blob = await resp.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر تحويل الصورة للتخزين المحلي.'));
    reader.readAsDataURL(blob);
  });
}
