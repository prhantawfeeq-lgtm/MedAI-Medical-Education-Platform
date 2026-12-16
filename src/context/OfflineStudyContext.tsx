import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useSmartMemory } from './FirebaseMemoryContext';
import { apiPatch } from '../utils/api';
import { offlineDb, urlToDataUrl } from '../utils/offlineDb';
import type {
  Flashcard,
  MedicalIllustration,
  OfflineQuizScore,
  OfflineSavedExplanation,
  OfflineSavedImage,
  OfflineSavedPdf,
  OfflineSavedQuiz,
  OfflineSavedSummary,
  OfflineSyncTask,
} from '../types/medai';

interface OfflineStudyContextValue {
  isOnline: boolean;
  isLoaded: boolean;
  isSyncing: boolean;
  lastSyncAt: number | null;
  syncMessage: string | null;
  pdfs: OfflineSavedPdf[];
  explanations: OfflineSavedExplanation[];
  summaries: OfflineSavedSummary[];
  quizzes: OfflineSavedQuiz[];
  images: OfflineSavedImage[];
  syncQueue: OfflineSyncTask[];
  savePdfOffline: (item: OfflineSavedPdf) => Promise<void>;
  deletePdfOffline: (id: string) => Promise<void>;
  saveExplanationOffline: (item: OfflineSavedExplanation) => Promise<void>;
  deleteExplanationOffline: (id: string) => Promise<void>;
  saveSummaryOffline: (item: OfflineSavedSummary) => Promise<void>;
  deleteSummaryOffline: (id: string) => Promise<void>;
  saveQuizOffline: (item: OfflineSavedQuiz) => Promise<void>;
  deleteQuizOffline: (id: string) => Promise<void>;
  recordQuizAttempt: (
    quizId: string,
    answers: Record<string, string>,
    score: OfflineQuizScore
  ) => Promise<void>;
  saveImageOffline: (item: OfflineSavedImage) => Promise<void>;
  saveIllustrationOffline: (illustration: MedicalIllustration) => Promise<void>;
  deleteImageOffline: (id: string) => Promise<void>;
  cacheFlashcardsOffline: (cards: Flashcard[]) => Promise<void>;
  getOfflineFlashcards: () => Promise<Flashcard[]>;
  queueFlashcardProgress: (card: Flashcard, nextMastered: boolean) => Promise<void>;
  queueMemoryReviewSync: (
    topicId: string,
    quality: 'hard' | 'good' | 'easy',
    customIntervalDays?: number
  ) => Promise<void>;
  syncNow: () => Promise<void>;
}

const OfflineStudyContext = createContext<OfflineStudyContextValue | null>(null);

export const OfflineStudyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const { user, recordStudiedTopic, reviewTopic } = useSmartMemory();

  const [isLoaded, setIsLoaded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const [pdfs, setPdfs] = useState<OfflineSavedPdf[]>([]);
  const [explanations, setExplanations] = useState<OfflineSavedExplanation[]>([]);
  const [summaries, setSummaries] = useState<OfflineSavedSummary[]>([]);
  const [quizzes, setQuizzes] = useState<OfflineSavedQuiz[]>([]);
  const [images, setImages] = useState<OfflineSavedImage[]>([]);
  const [syncQueue, setSyncQueue] = useState<OfflineSyncTask[]>([]);

  const syncingRef = useRef(false);

  const reloadAll = useCallback(async () => {
    const [p, e, s, q, i, sq] = await Promise.all([
      offlineDb.getPdfs(),
      offlineDb.getExplanations(),
      offlineDb.getSummaries(),
      offlineDb.getQuizzes(),
      offlineDb.getImages(),
      offlineDb.getSyncQueue(),
    ]);
    setPdfs(p);
    setExplanations(e);
    setSummaries(s);
    setQuizzes(q);
    setImages(i);
    setSyncQueue(sq);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || syncingRef.current) return;
    const queue = await offlineDb.getSyncQueue();
    if (queue.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);
    setSyncMessage(null);

    let syncedCount = 0;
    try {
      for (const task of queue) {
        try {
          if (task.kind === 'flashcard_toggle') {
            const cardId = String(task.payload.cardId || '');
            const mastered = Boolean(task.payload.mastered);
            if (cardId) {
              await apiPatch(`/api/flashcards/${cardId}`, {
                mastered,
                incrementReview: true,
              });
            }
            await offlineDb.deleteSyncTask(task.id);
            syncedCount++;
          } else if (task.kind === 'quiz_completed') {
            if (user) {
              await recordStudiedTopic({
                topicTitleArabic: `اختبار MCQ: ${String(task.payload.topic || 'موضوع طبي')}`,
                topicTitleEnglish: String(task.payload.topic || 'Medical MCQ'),
                subject: 'Internal Medicine',
                sourceFeature: 'mcq',
                summaryFactArabic: `نتيجة المراجعة دون إنترنت: ${Number(task.payload.correct || 0)} من ${Number(task.payload.total || 0)} أسئلة صحيحة.`,
                fullExplanationArabic: `تم إكمال اختبار (${String(task.payload.topic || '')}) في وضع الدراسة دون إنترنت ومزامنته تلقائياً مع حسابك في Firebase.`,
                forceSaveWithConsent: true,
              });
            }
            await offlineDb.deleteSyncTask(task.id);
            syncedCount++;
          } else if (task.kind === 'memory_review') {
            const topicId = String(task.payload.topicId || '');
            const quality = (task.payload.quality as 'hard' | 'good' | 'easy') || 'good';
            const customIntervalDays =
              typeof task.payload.customIntervalDays === 'number'
                ? task.payload.customIntervalDays
                : undefined;
            if (topicId) {
              await reviewTopic(topicId, quality, customIntervalDays);
            }
            await offlineDb.deleteSyncTask(task.id);
            syncedCount++;
          }
        } catch (err) {
          await offlineDb.enqueueSync({
            ...task,
            status: 'failed',
            errorMessage: err instanceof Error ? err.message : 'Sync failed',
          });
        }
      }

      const remaining = await offlineDb.getSyncQueue();
      setSyncQueue(remaining);
      if (syncedCount > 0) {
        setLastSyncAt(Date.now());
        setSyncMessage(`تمت مزامنة ${syncedCount} عناصر دراسية مع الخادم وFirebase بنجاح.`);
      }
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [recordStudiedTopic, reviewTopic, user]);

  // Automatic sync when connectivity returns or Firebase user becomes available
  useEffect(() => {
    if (isOnline) {
      void syncNow();
    }
  }, [isOnline, user, syncNow]);

  const savePdfOffline = async (item: OfflineSavedPdf) => {
    await offlineDb.savePdf(item);
    setPdfs(await offlineDb.getPdfs());
  };

  const deletePdfOffline = async (id: string) => {
    await offlineDb.deletePdf(id);
    setPdfs(await offlineDb.getPdfs());
  };

  const saveExplanationOffline = async (item: OfflineSavedExplanation) => {
    await offlineDb.saveExplanation(item);
    setExplanations(await offlineDb.getExplanations());
  };

  const deleteExplanationOffline = async (id: string) => {
    await offlineDb.deleteExplanation(id);
    setExplanations(await offlineDb.getExplanations());
  };

  const saveSummaryOffline = async (item: OfflineSavedSummary) => {
    await offlineDb.saveSummary(item);
    setSummaries(await offlineDb.getSummaries());
  };

  const deleteSummaryOffline = async (id: string) => {
    await offlineDb.deleteSummary(id);
    setSummaries(await offlineDb.getSummaries());
  };

  const saveQuizOffline = async (item: OfflineSavedQuiz) => {
    await offlineDb.saveQuiz(item);
    setQuizzes(await offlineDb.getQuizzes());
  };

  const deleteQuizOffline = async (id: string) => {
    await offlineDb.deleteQuiz(id);
    setQuizzes(await offlineDb.getQuizzes());
  };

  const recordQuizAttempt = async (
    quizId: string,
    answers: Record<string, string>,
    score: OfflineQuizScore
  ) => {
    const existing = (await offlineDb.getQuizzes()).find((q) => q.id === quizId);
    if (existing) {
      await offlineDb.saveQuiz({
        ...existing,
        lastAnswers: answers,
        lastScore: score,
      });
      setQuizzes(await offlineDb.getQuizzes());
    }

    const task: OfflineSyncTask = {
      id: `sync_quiz_${quizId}_${Date.now()}`,
      kind: 'quiz_completed',
      payload: {
        quizId,
        topic: existing?.topic || 'Saved Medical Quiz',
        correct: score.correct,
        total: score.total,
        completedAt: score.completedAt,
      },
      createdAt: Date.now(),
      status: 'pending',
    };
    await offlineDb.enqueueSync(task);
    setSyncQueue(await offlineDb.getSyncQueue());
    if (navigator.onLine) {
      void syncNow();
    }
  };

  const saveImageOffline = async (item: OfflineSavedImage) => {
    let safeDataUrl = item.imageDataUrl;
    try {
      safeDataUrl = await urlToDataUrl(item.imageDataUrl);
    } catch {
      // Fallback to provided URL (service worker runtime cache also caches it)
    }
    await offlineDb.saveImage({ ...item, imageDataUrl: safeDataUrl });
    setImages(await offlineDb.getImages());
  };

  const saveIllustrationOffline = async (illustration: MedicalIllustration) => {
    await saveImageOffline({
      id: `ill_${illustration.id}`,
      titleArabic: illustration.titleArabic,
      titleEnglish: illustration.titleEnglish,
      discipline: illustration.discipline,
      imageDataUrl: illustration.imageUrl,
      sourceKind: illustration.sourceKind,
      sourceAttribution: `${illustration.sourceName}${
        illustration.sourceLicense ? ` · ${illustration.sourceLicense}` : ''
      }`,
      scientificCaptionArabic: illustration.scientificCaptionArabic,
      pins: illustration.pins,
      savedAt: Date.now(),
    });
  };

  const deleteImageOffline = async (id: string) => {
    await offlineDb.deleteImage(id);
    setImages(await offlineDb.getImages());
  };

  const cacheFlashcardsOffline = useCallback(async (cards: Flashcard[]) => {
    await offlineDb.replaceFlashcards(cards);
  }, []);

  const getOfflineFlashcards = useCallback(async () => {
    return offlineDb.getFlashcards();
  }, []);

  const queueFlashcardProgress = async (card: Flashcard, nextMastered: boolean) => {
    const updatedCard: Flashcard = {
      ...card,
      mastered: nextMastered,
      reviewCount: card.reviewCount + 1,
    };
    await offlineDb.saveFlashcard(updatedCard);
    await offlineDb.enqueueSync({
      id: `sync_fc_${card.id}_${Date.now()}`,
      kind: 'flashcard_toggle',
      payload: { cardId: card.id, mastered: nextMastered },
      createdAt: Date.now(),
      status: 'pending',
    });
    setSyncQueue(await offlineDb.getSyncQueue());
    if (navigator.onLine) {
      void syncNow();
    }
  };

  const queueMemoryReviewSync = async (
    topicId: string,
    quality: 'hard' | 'good' | 'easy',
    customIntervalDays?: number
  ) => {
    await offlineDb.enqueueSync({
      id: `sync_mem_${topicId}_${Date.now()}`,
      kind: 'memory_review',
      payload: { topicId, quality, customIntervalDays },
      createdAt: Date.now(),
      status: 'pending',
    });
    setSyncQueue(await offlineDb.getSyncQueue());
    if (navigator.onLine) {
      void syncNow();
    }
  };

  return (
    <OfflineStudyContext.Provider
      value={{
        isOnline,
        isLoaded,
        isSyncing,
        lastSyncAt,
        syncMessage,
        pdfs,
        explanations,
        summaries,
        quizzes,
        images,
        syncQueue,
        savePdfOffline,
        deletePdfOffline,
        saveExplanationOffline,
        deleteExplanationOffline,
        saveSummaryOffline,
        deleteSummaryOffline,
        saveQuizOffline,
        deleteQuizOffline,
        recordQuizAttempt,
        saveImageOffline,
        saveIllustrationOffline,
        deleteImageOffline,
        cacheFlashcardsOffline,
        getOfflineFlashcards,
        queueFlashcardProgress,
        queueMemoryReviewSync,
        syncNow,
      }}
    >
      {children}
    </OfflineStudyContext.Provider>
  );
};

export function useOfflineStudy() {
  const ctx = useContext(OfflineStudyContext);
  if (!ctx) {
    throw new Error('useOfflineStudy must be used inside OfflineStudyProvider');
  }
  return ctx;
}
