package com.medai.app.util

import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

data class Sm2State(
    val easeFactor: Double = 2.5,
    val intervalDays: Int = 1,
    val repetitions: Int = 0
)

data class Sm2NextResult(
    val easeFactor: Double,
    val intervalDays: Int,
    val repetitions: Int,
    val nextReviewAtEpochMs: Long,
    val lastReviewedAtEpochMs: Long,
    val mastered: Boolean
)

/**
 * Pure SM-2 Spaced Repetition calculator shared between Smart Memory & Flashcards.
 */
object Sm2Scheduler {
    private const val DAY_MS = 24L * 60L * 60L * 1000L

    fun calculateNext(
        current: Sm2State,
        quality: String, // "hard" | "good" | "easy"
        nowMs: Long = System.currentTimeMillis(),
        customIntervalDays: Int? = null
    ): Sm2NextResult {
        var nextReps = current.repetitions + 1
        var nextEase = current.easeFactor
        val nextInterval: Int

        when {
            customIntervalDays != null && customIntervalDays >= 1 -> {
                nextInterval = min(customIntervalDays, 365)
            }
            quality == "hard" -> {
                nextReps = 0
                nextInterval = 1
                nextEase = max(1.3, current.easeFactor - 0.2)
            }
            quality == "good" -> {
                nextInterval = if (current.repetitions == 0) {
                    1
                } else {
                    min((current.intervalDays * nextEase).roundToInt(), 180)
                }
            }
            else -> {
                nextEase = min(3.5, current.easeFactor + 0.15)
                nextInterval = min(max((current.intervalDays * nextEase * 1.3).roundToInt(), 2), 365)
            }
        }

        val clampedEase = (nextEase * 100.0).roundToInt() / 100.0
        val nextReviewAt = nowMs + nextInterval.toLong() * DAY_MS
        val mastered = nextReps >= 3 && nextInterval >= 7

        return Sm2NextResult(
            easeFactor = clampedEase,
            intervalDays = nextInterval,
            repetitions = nextReps,
            nextReviewAtEpochMs = nextReviewAt,
            lastReviewedAtEpochMs = nowMs,
            mastered = mastered
        )
    }
}
