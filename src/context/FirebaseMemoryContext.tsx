import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  LearningHistoryItem,
  LearningSourceFeature,
  SmartNotificationItem,
  SmartNotificationType,
  UserMemoryProfile,
} from '../types/medai';

const LOCAL_PROFILE_KEY = 'medai_smart_memory_profile_v1';
const LOCAL_HISTORY_KEY = 'medai_smart_memory_history_v1';
const LOCAL_NOTIFS_KEY = 'medai_smart_memory_notifs_v1';
const LAST_PERIODIC_NOTIF_KEY = 'medai_last_periodic_notif_at_v1';

const DEFAULT_PROFILE: UserMemoryProfile = {
  uid: 'local-student',
  displayName: 'طالب طب',
  consentToLearningHistory: false,
  notificationsPaused: false,
  notificationFrequencyHours: 24,
  quietHoursStart: 22,
  quietHoursEnd: 7,
  preferredSubjects: [
    'Anatomy',
    'Physiology',
    'Histology',
    'Biochemistry',
    'Parasitology',
    'Pharmacology',
  ],
  defaultIntervalDays: 1,
};

interface RecordTopicInput {
  topicTitleArabic: string;
  topicTitleEnglish: string;
  subject: string;
  sourceFeature: LearningSourceFeature;
  summaryFactArabic: string;
  fullExplanationArabic: string;
  clinicalScenarioArabic?: string;
  questionText?: string;
  reviewEnabled?: boolean;
  forceSaveWithConsent?: boolean;
}

interface CreateNotificationInput {
  type: SmartNotificationType;
  topicId?: string;
  titleArabic: string;
  titleEnglish: string;
  factPreviewArabic: string;
  fullExplanationArabic: string;
  clinicalScenarioArabic?: string;
  subject: string;
}

interface FirebaseMemoryContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserMemoryProfile;
  learningHistory: LearningHistoryItem[];
  notifications: SmartNotificationItem[];
  unreadCount: number;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  updateProfile: (patch: Partial<UserMemoryProfile>) => Promise<void>;
  recordStudiedTopic: (input: RecordTopicInput) => Promise<LearningHistoryItem | null>;
  retrieveRelevantMemories: (queryText: string, maxResults?: number) => LearningHistoryItem[];
  reviewTopic: (
    topicId: string,
    quality: 'hard' | 'good' | 'easy',
    customIntervalDays?: number
  ) => Promise<void>;
  updateTopicInterval: (topicId: string, intervalDays: number) => Promise<void>;
  toggleTopicReviewEnabled: (topicId: string, reviewEnabled: boolean) => Promise<void>;
  updateTopicSubject: (topicId: string, subject: string) => Promise<void>;
  deleteTopic: (topicId: string) => Promise<void>;
  createNotification: (input: CreateNotificationInput) => Promise<SmartNotificationItem | null>;
  triggerPeriodicReviewNotification: (force?: boolean) => Promise<SmartNotificationItem | null>;
  markNotificationRead: (notifId: string) => Promise<void>;
  deleteAllLearningHistory: () => Promise<void>;
  isQuietHoursNow: () => boolean;
}

const FirebaseMemoryContext = createContext<FirebaseMemoryContextValue | null>(null);

function clampString(val: string, max: number, fallback = ''): string {
  const trimmed = (val || '').trim();
  if (!trimmed) return fallback;
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const FirebaseMemoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserMemoryProfile>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
      return raw ? { ...DEFAULT_PROFILE, ...JSON.parse(raw) } : DEFAULT_PROFILE;
    } catch {
      return DEFAULT_PROFILE;
    }
  });

  const [learningHistory, setLearningHistory] = useState<LearningHistoryItem[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [notifications, setNotifications] = useState<SmartNotificationItem[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_NOTIFS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Ensure parent /users/{uid} exists when signed in and subscribe to Firestore collections
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    const userDocPath = `users/${uid}`;
    const userDocRef = doc(db, 'users', uid);

    let cancelled = false;
    (async () => {
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists() && !cancelled) {
          const initial: Record<string, unknown> = {
            uid,
            displayName: clampString(user.displayName || 'طالب طب', 120, 'طالب طب'),
            consentToLearningHistory: profile.consentToLearningHistory,
            notificationsPaused: profile.notificationsPaused,
            notificationFrequencyHours: profile.notificationFrequencyHours,
            quietHoursStart: profile.quietHoursStart,
            quietHoursEnd: profile.quietHoursEnd,
            preferredSubjects: profile.preferredSubjects.slice(0, 10),
            defaultIntervalDays: profile.defaultIntervalDays,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userDocRef, initial);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, userDocPath);
      }
    })();

    const unsubProfile = onSnapshot(
      userDocRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setProfile({
            uid,
            displayName: String(d.displayName || 'طالب طب'),
            consentToLearningHistory: Boolean(d.consentToLearningHistory),
            notificationsPaused: Boolean(d.notificationsPaused),
            notificationFrequencyHours: Number(d.notificationFrequencyHours || 24),
            quietHoursStart: Number(d.quietHoursStart ?? 22),
            quietHoursEnd: Number(d.quietHoursEnd ?? 7),
            preferredSubjects: Array.isArray(d.preferredSubjects) ? d.preferredSubjects : [],
            defaultIntervalDays: Number(d.defaultIntervalDays || 1),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, userDocPath)
    );

    const historyPath = `users/${uid}/learningHistory`;
    const historyQuery = query(
      collection(db, 'users', uid, 'learningHistory'),
      where('uid', '==', uid),
      orderBy('nextReviewAt', 'asc'),
      limit(50)
    );
    const unsubHistory = onSnapshot(
      historyQuery,
      (snap) => {
        const items: LearningHistoryItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: String(data.uid),
            topicTitleArabic: String(data.topicTitleArabic),
            topicTitleEnglish: String(data.topicTitleEnglish),
            subject: String(data.subject),
            sourceFeature: data.sourceFeature as LearningSourceFeature,
            summaryFactArabic: String(data.summaryFactArabic),
            fullExplanationArabic: String(data.fullExplanationArabic),
            clinicalScenarioArabic: String(data.clinicalScenarioArabic || ''),
            questionText: typeof data.questionText === 'string' ? data.questionText : '',
            reviewEnabled: typeof data.reviewEnabled === 'boolean' ? data.reviewEnabled : true,
            intervalDays: Number(data.intervalDays || 1),
            easeFactor: Number(data.easeFactor || 2.5),
            repetitions: Number(data.repetitions || 0),
            nextReviewAt: Number(data.nextReviewAt || Date.now()),
            lastReviewedAt: Number(data.lastReviewedAt || Date.now()),
            mastered: Boolean(data.mastered),
          };
        });
        setLearningHistory(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, historyPath)
    );

    const notifsPath = `users/${uid}/smartNotifications`;
    const notifsQuery = query(
      collection(db, 'users', uid, 'smartNotifications'),
      where('uid', '==', uid),
      orderBy('scheduledFor', 'desc'),
      limit(50)
    );
    const unsubNotifs = onSnapshot(
      notifsQuery,
      (snap) => {
        const items: SmartNotificationItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: String(data.uid),
            type: data.type as SmartNotificationType,
            topicId: String(data.topicId || ''),
            titleArabic: String(data.titleArabic),
            titleEnglish: String(data.titleEnglish),
            factPreviewArabic: String(data.factPreviewArabic),
            fullExplanationArabic: String(data.fullExplanationArabic),
            clinicalScenarioArabic: String(data.clinicalScenarioArabic || ''),
            subject: String(data.subject),
            read: Boolean(data.read),
            scheduledFor: Number(data.scheduledFor || Date.now()),
          };
        });
        setNotifications(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, notifsPath)
    );

    return () => {
      cancelled = true;
      unsubProfile();
      unsubHistory();
      unsubNotifs();
    };
  }, [authReady, user]);

  // Persist local fallback when signed out
  useEffect(() => {
    if (!user) {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(profile));
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(learningHistory));
      localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify(notifications));
    }
  }, [user, profile, learningHistory, notifications]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? `تعذر تسجيل الدخول عبر Google: ${err.message}`
          : 'تعذر تسجيل الدخول عبر Google.'
      );
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  const isQuietHoursNow = useCallback(() => {
    const hour = new Date().getHours();
    const { quietHoursStart, quietHoursEnd } = profile;
    if (quietHoursStart === quietHoursEnd) return false;
    if (quietHoursStart < quietHoursEnd) {
      return hour >= quietHoursStart && hour < quietHoursEnd;
    }
    return hour >= quietHoursStart || hour < quietHoursEnd;
  }, [profile]);

  const updateProfile = async (patch: Partial<UserMemoryProfile>) => {
    const next: UserMemoryProfile = {
      ...profile,
      ...patch,
      preferredSubjects: (patch.preferredSubjects ?? profile.preferredSubjects).slice(0, 15),
      notificationFrequencyHours: Math.min(
        Math.max(Math.round(patch.notificationFrequencyHours ?? profile.notificationFrequencyHours), 1),
        168
      ),
      quietHoursStart: Math.min(
        Math.max(Math.round(patch.quietHoursStart ?? profile.quietHoursStart), 0),
        23
      ),
      quietHoursEnd: Math.min(
        Math.max(Math.round(patch.quietHoursEnd ?? profile.quietHoursEnd), 0),
        23
      ),
      defaultIntervalDays: Math.min(
        Math.max(Math.round(patch.defaultIntervalDays ?? profile.defaultIntervalDays), 1),
        30
      ),
    };
    setProfile(next);

    if (user) {
      const userPath = `users/${user.uid}`;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          displayName: clampString(next.displayName, 120, 'طالب طب'),
          consentToLearningHistory: next.consentToLearningHistory,
          notificationsPaused: next.notificationsPaused,
          notificationFrequencyHours: next.notificationFrequencyHours,
          quietHoursStart: next.quietHoursStart,
          quietHoursEnd: next.quietHoursEnd,
          preferredSubjects: next.preferredSubjects.slice(0, 15).map((s) => clampString(s, 80)),
          defaultIntervalDays: next.defaultIntervalDays,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    }
  };

  const createNotification = async (
    input: CreateNotificationInput
  ): Promise<SmartNotificationItem | null> => {
    if (profile.notificationsPaused) {
      return null;
    }

    const id = makeSafeId('notif');
    const now = Date.now();
    const uid = user?.uid ?? 'local-student';

    const item: SmartNotificationItem = {
      id,
      uid,
      type: input.type,
      topicId: clampString(input.topicId || '', 128),
      titleArabic: clampString(input.titleArabic, 240, 'تذكير تعليمي'),
      titleEnglish: clampString(input.titleEnglish, 200, 'Medical Fact'),
      factPreviewArabic: clampString(input.factPreviewArabic, 600, input.titleArabic),
      fullExplanationArabic: clampString(input.fullExplanationArabic, 8000, input.factPreviewArabic),
      clinicalScenarioArabic: clampString(input.clinicalScenarioArabic || '', 4000),
      subject: clampString(input.subject, 100, 'Medicine'),
      read: false,
      scheduledFor: now,
    };

    if (user) {
      const path = `users/${user.uid}/smartNotifications/${id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'smartNotifications', id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    } else {
      setNotifications((prev) => [item, ...prev].slice(0, 50));
    }

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      !isQuietHoursNow()
    ) {
      try {
        new Notification(`MedAI · ${item.titleArabic}`, {
          body: item.factPreviewArabic,
        });
      } catch {
        // Ignore if browser blocks Notification constructor inside sandboxed iframe
      }
    }

    return item;
  };

  const recordStudiedTopic = async (
    input: RecordTopicInput
  ): Promise<LearningHistoryItem | null> => {
    if (!profile.consentToLearningHistory && !input.forceSaveWithConsent) {
      return null;
    }

    if (!profile.consentToLearningHistory && input.forceSaveWithConsent) {
      await updateProfile({ consentToLearningHistory: true });
    }

    const id = makeSafeId('topic');
    const now = Date.now();
    const intervalDays = profile.defaultIntervalDays || 1;
    const nextReviewAt = now + intervalDays * 24 * 60 * 60 * 1000;
    const uid = user?.uid ?? 'local-student';

    const item: LearningHistoryItem = {
      id,
      uid,
      topicTitleArabic: clampString(input.topicTitleArabic, 240, 'موضوع طبي'),
      topicTitleEnglish: clampString(input.topicTitleEnglish, 200, 'Medical Topic'),
      subject: clampString(input.subject, 100, 'Internal Medicine'),
      sourceFeature: input.sourceFeature,
      summaryFactArabic: clampString(input.summaryFactArabic, 1500, input.topicTitleArabic),
      fullExplanationArabic: clampString(input.fullExplanationArabic, 8000, input.summaryFactArabic),
      clinicalScenarioArabic: clampString(input.clinicalScenarioArabic || '', 4000),
      questionText: clampString(input.questionText || '', 1000),
      reviewEnabled: input.reviewEnabled ?? true,
      intervalDays,
      easeFactor: 2.5,
      repetitions: 0,
      nextReviewAt,
      lastReviewedAt: now,
      mastered: false,
    };

    if (user) {
      const path = `users/${user.uid}/learningHistory/${id}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'learningHistory', id), {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    } else {
      setLearningHistory((prev) => [item, ...prev].slice(0, 100));
    }

    if (!profile.notificationsPaused && !isQuietHoursNow()) {
      await createNotification({
        type: 'spaced_review',
        topicId: id,
        titleArabic: `مراجعة مجدولة: ${item.topicTitleArabic}`,
        titleEnglish: item.topicTitleEnglish,
        factPreviewArabic: item.summaryFactArabic.slice(0, 220),
        fullExplanationArabic: item.fullExplanationArabic,
        clinicalScenarioArabic: item.clinicalScenarioArabic,
        subject: item.subject,
      });
    }

    return item;
  };

  const retrieveRelevantMemories = useCallback(
    (queryText: string, maxResults = 4): LearningHistoryItem[] => {
      if (learningHistory.length === 0) return [];
      const tokens = queryText
        .toLowerCase()
        .split(/[\s،,.;:()\-_/؟?!]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);

      const scored = learningHistory
        .filter((item) => item.reviewEnabled !== false)
        .map((item) => {
          const haystack = [
            item.topicTitleArabic,
            item.topicTitleEnglish,
            item.subject,
            item.questionText || '',
            item.summaryFactArabic,
            item.fullExplanationArabic.slice(0, 1000),
          ]
            .join(' ')
            .toLowerCase();

          let score = 0;
          for (const tok of tokens) {
            if (haystack.includes(tok)) {
              score += item.topicTitleEnglish.toLowerCase().includes(tok) ||
                item.topicTitleArabic.toLowerCase().includes(tok)
                ? 4
                : 2;
            }
          }
          if (profile.preferredSubjects.includes(item.subject)) {
            score += 1;
          }
          return { item, score };
        })
        .sort((a, b) => b.score - a.score || b.item.lastReviewedAt - a.item.lastReviewedAt);

      const strongMatches = scored.filter((s) => s.score >= 2).slice(0, maxResults);
      if (strongMatches.length > 0) {
        return strongMatches.map((s) => s.item);
      }
      return scored.slice(0, Math.min(2, maxResults)).map((s) => s.item);
    },
    [learningHistory, profile.preferredSubjects]
  );

  const reviewTopic = async (
    topicId: string,
    quality: 'hard' | 'good' | 'easy',
    customIntervalDays?: number
  ) => {
    const existingItem = learningHistory.find((t) => t.id === topicId);
    if (!existingItem) return;

    let nextReps = existingItem.repetitions + 1;
    let nextEase = existingItem.easeFactor;
    let nextInterval = existingItem.intervalDays;

    if (customIntervalDays && customIntervalDays >= 1) {
      nextInterval = Math.min(Math.round(customIntervalDays), 365);
    } else if (quality === 'hard') {
      nextReps = 0;
      nextInterval = 1;
      nextEase = Math.max(1.3, Number((existingItem.easeFactor - 0.2).toFixed(2)));
    } else if (quality === 'good') {
      nextInterval =
        existingItem.repetitions === 0
          ? Math.max(profile.defaultIntervalDays, 1)
          : Math.min(Math.round(existingItem.intervalDays * nextEase), 180);
    } else {
      nextEase = Math.min(3.5, Number((existingItem.easeFactor + 0.15).toFixed(2)));
      nextInterval = Math.min(Math.max(Math.round(existingItem.intervalDays * nextEase * 1.3), 2), 365);
    }

    const now = Date.now();
    const nextReviewAt = now + nextInterval * 24 * 60 * 60 * 1000;
    const mastered = nextReps >= 3 && nextInterval >= 7;

    if (user) {
      const path = `users/${user.uid}/learningHistory/${topicId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'learningHistory', topicId), {
          intervalDays: nextInterval,
          easeFactor: nextEase,
          repetitions: nextReps,
          nextReviewAt,
          lastReviewedAt: now,
          mastered,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setLearningHistory((prev) =>
        prev.map((t) =>
          t.id === topicId
            ? {
                ...t,
                intervalDays: nextInterval,
                easeFactor: nextEase,
                repetitions: nextReps,
                nextReviewAt,
                lastReviewedAt: now,
                mastered,
              }
            : t
        )
      );
    }
  };

  const updateTopicInterval = async (topicId: string, intervalDays: number) => {
    const safeDays = Math.min(Math.max(Math.round(intervalDays), 1), 365);
    const now = Date.now();
    const nextReviewAt = now + safeDays * 24 * 60 * 60 * 1000;

    if (user) {
      const path = `users/${user.uid}/learningHistory/${topicId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'learningHistory', topicId), {
          intervalDays: safeDays,
          nextReviewAt,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setLearningHistory((prev) =>
        prev.map((t) => (t.id === topicId ? { ...t, intervalDays: safeDays, nextReviewAt } : t))
      );
    }
  };

  const toggleTopicReviewEnabled = async (topicId: string, reviewEnabled: boolean) => {
    if (user) {
      const path = `users/${user.uid}/learningHistory/${topicId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'learningHistory', topicId), {
          reviewEnabled,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setLearningHistory((prev) =>
        prev.map((t) => (t.id === topicId ? { ...t, reviewEnabled } : t))
      );
    }
  };

  const updateTopicSubject = async (topicId: string, subject: string) => {
    const safeSubject = clampString(subject, 100, 'Internal Medicine');
    if (user) {
      const path = `users/${user.uid}/learningHistory/${topicId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'learningHistory', topicId), {
          subject: safeSubject,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setLearningHistory((prev) =>
        prev.map((t) => (t.id === topicId ? { ...t, subject: safeSubject } : t))
      );
    }
  };

  const deleteTopic = async (topicId: string) => {
    if (user) {
      const path = `users/${user.uid}/learningHistory/${topicId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'learningHistory', topicId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    } else {
      setLearningHistory((prev) => prev.filter((t) => t.id !== topicId));
    }
  };

  const triggerPeriodicReviewNotification = useCallback(
    async (force = false): Promise<SmartNotificationItem | null> => {
      if (profile.notificationsPaused) return null;
      if (!force && isQuietHoursNow()) return null;

      const now = Date.now();
      const freqMs = profile.notificationFrequencyHours * 60 * 60 * 1000;
      const lastSent = Number(localStorage.getItem(LAST_PERIODIC_NOTIF_KEY) || 0);
      if (!force && now - lastSent < freqMs) {
        return null;
      }

      const eligible = learningHistory.filter(
        (t) =>
          t.reviewEnabled !== false &&
          !t.mastered &&
          (profile.preferredSubjects.length === 0 || profile.preferredSubjects.includes(t.subject))
      );

      const candidate =
        eligible.find((t) => t.nextReviewAt <= now) ||
        eligible[0] ||
        learningHistory.find((t) => t.reviewEnabled !== false);

      if (!candidate) return null;

      localStorage.setItem(LAST_PERIODIC_NOTIF_KEY, String(now));
      return createNotification({
        type: 'spaced_review',
        topicId: candidate.id,
        titleArabic: `تذكير مراجعة دورية: ${candidate.topicTitleArabic}`,
        titleEnglish: candidate.topicTitleEnglish,
        factPreviewArabic: candidate.summaryFactArabic.slice(0, 220),
        fullExplanationArabic: candidate.fullExplanationArabic,
        clinicalScenarioArabic: candidate.clinicalScenarioArabic,
        subject: candidate.subject,
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [learningHistory, profile.notificationsPaused, profile.notificationFrequencyHours, profile.preferredSubjects, isQuietHoursNow]
  );

  // Background periodic check on Web while app is open (respects frequency & quiet hours)
  useEffect(() => {
    if (!profile.consentToLearningHistory || profile.notificationsPaused || learningHistory.length === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      void triggerPeriodicReviewNotification(false);
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [
    profile.consentToLearningHistory,
    profile.notificationsPaused,
    learningHistory.length,
    triggerPeriodicReviewNotification,
  ]);

  const markNotificationRead = async (notifId: string) => {
    if (user) {
      const path = `users/${user.uid}/smartNotifications/${notifId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'smartNotifications', notifId), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    } else {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
      );
    }
  };

  const deleteAllLearningHistory = async () => {
    if (user) {
      const uid = user.uid;
      try {
        // Paginated batch delete for multi-year learning histories
        while (true) {
          const historySnap = await getDocs(
            query(collection(db, 'users', uid, 'learningHistory'), where('uid', '==', uid), limit(100))
          );
          const notifsSnap = await getDocs(
            query(collection(db, 'users', uid, 'smartNotifications'), where('uid', '==', uid), limit(100))
          );
          if (historySnap.empty && notifsSnap.empty) break;
          const batch = writeBatch(db);
          historySnap.docs.forEach((d) => batch.delete(d.ref));
          notifsSnap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${uid}/learningHistory`);
      }
    }
    setLearningHistory([]);
    setNotifications([]);
    localStorage.removeItem(LOCAL_HISTORY_KEY);
    localStorage.removeItem(LOCAL_NOTIFS_KEY);
    localStorage.removeItem(LAST_PERIODIC_NOTIF_KEY);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <FirebaseMemoryContext.Provider
      value={{
        authReady,
        user,
        profile,
        learningHistory,
        notifications,
        unreadCount,
        authError,
        signInWithGoogle,
        signOutUser,
        updateProfile,
        recordStudiedTopic,
        retrieveRelevantMemories,
        reviewTopic,
        updateTopicInterval,
        toggleTopicReviewEnabled,
        updateTopicSubject,
        deleteTopic,
        createNotification,
        triggerPeriodicReviewNotification,
        markNotificationRead,
        deleteAllLearningHistory,
        isQuietHoursNow,
      }}
    >
      {children}
    </FirebaseMemoryContext.Provider>
  );
};

export function useSmartMemory() {
  const ctx = useContext(FirebaseMemoryContext);
  if (!ctx) {
    throw new Error('useSmartMemory must be used inside FirebaseMemoryProvider');
  }
  return ctx;
}
