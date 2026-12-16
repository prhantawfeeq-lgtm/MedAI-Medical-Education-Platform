export type Sm2Quality = 'hard' | 'good' | 'easy';

export interface Sm2State {
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  lastReviewedAt: number;
  mastered: boolean;
}

export function calculateNextSm2State(
  current: Partial<Sm2State>,
  quality: Sm2Quality,
  nowMs = Date.now(),
  customIntervalDays?: number
): Sm2State {
  const prevReps = Math.max(0, Number(current.repetitions ?? 0));
  const prevInterval = Math.max(1, Number(current.intervalDays ?? 1));
  const prevEase = Math.min(3.5, Math.max(1.3, Number(current.easeFactor ?? 2.5)));

  let nextReps = prevReps + 1;
  let nextEase = prevEase;
  let nextInterval = prevInterval;

  if (customIntervalDays && customIntervalDays >= 1) {
    nextInterval = Math.min(Math.round(customIntervalDays), 365);
  } else if (quality === 'hard') {
    nextReps = 0;
    nextInterval = 1;
    nextEase = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
  } else if (quality === 'good') {
    nextInterval =
      prevReps === 0
        ? 1
        : prevReps === 1
        ? 6
        : Math.min(Math.round(prevInterval * nextEase), 180);
  } else {
    nextEase = Math.min(3.5, Number((prevEase + 0.15).toFixed(2)));
    nextInterval =
      prevReps === 0
        ? 4
        : Math.min(Math.max(Math.round(prevInterval * nextEase * 1.3), 4), 365);
  }

  const nextReviewAt = nowMs + nextInterval * 24 * 60 * 60 * 1000;
  const mastered = nextReps >= 3 && nextInterval >= 7;

  return {
    repetitions: nextReps,
    intervalDays: nextInterval,
    easeFactor: nextEase,
    nextReviewAt,
    lastReviewedAt: nowMs,
    mastered,
  };
}
