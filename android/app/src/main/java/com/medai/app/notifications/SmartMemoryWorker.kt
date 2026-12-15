package com.medai.app.notifications

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.hilt.work.HiltWorker
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.medai.app.MainActivity
import com.medai.app.data.local.SettingsDataStore
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.PatchFlashcardRequest
import com.medai.app.data.remote.SmartRecommendRequest
import com.medai.app.data.remote.StudiedTopicSummaryDto
import com.medai.app.data.repository.OfflineStudyVaultRepository
import com.medai.app.data.repository.SmartMemoryRepository
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.coroutines.flow.first
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.util.Calendar
import java.util.concurrent.TimeUnit

@Serializable
private data class PendingFlashcardSyncPayload(
    val mastered: Boolean,
    val easeFactor: Double = 2.5,
    val intervalDays: Int = 1,
    val repetitions: Int = 0,
    val nextReviewAt: Long = 0L,
    val lastReviewedAt: Long = 0L
)

@HiltWorker
class SmartMemoryWorker @AssistedInject constructor(
    @Assisted private val context: Context,
    @Assisted params: WorkerParameters,
    private val repository: SmartMemoryRepository,
    private val offlineVault: OfflineStudyVaultRepository,
    private val settingsDataStore: SettingsDataStore,
    private val apiService: MedAiApiService,
    private val json: Json
) : CoroutineWorker(context, params) {

    override suspend fun doWork(): Result {
        // 1. Drain pending offline progress sync queue idempotently when connected
        drainPendingOfflineSync()

        // 2. Evaluate Smart Memory notifications obeying consent, pause toggle, quiet hours, and daily cap
        val prefs = settingsDataStore.prefsFlow.first()
        val profile = repository.getProfile()
        val consent = profile?.consentToLearningHistory ?: prefs.consentToLearningHistory
        val paused = profile?.notificationsPaused ?: prefs.notificationsPaused
        val quietStart = profile?.quietHoursStart ?: prefs.quietHoursStart
        val quietEnd = profile?.quietHoursEnd ?: prefs.quietHoursEnd
        val preferredSubjects = profile?.preferredSubjects ?: prefs.preferredSubjectsCsv.split(",").filter { it.isNotBlank() }

        if (!consent || paused) {
            return Result.success()
        }
        if (isWithinQuietHours(quietStart, quietEnd)) {
            return Result.success()
        }
        if (!settingsDataStore.canSendNotificationToday(prefs.maxNotificationsPerDay)) {
            return Result.success()
        }

        val history = runCatching { repository.observeLearningHistory().first() }.getOrDefault(emptyList())
        val now = System.currentTimeMillis()
        val dueTopic = history.firstOrNull {
            it.reviewEnabled &&
                it.nextReviewAt <= now &&
                !it.mastered &&
                (preferredSubjects.isEmpty() || preferredSubjects.contains(it.subject))
        }

        if (dueTopic != null) {
            postEducationalNotification(
                notifId = dueTopic.id.hashCode(),
                deepLinkNotifId = dueTopic.id,
                title = "مراجعة طبية: ${dueTopic.topicTitleArabic}",
                body = dueTopic.summaryFactArabic
            )
            settingsDataStore.recordNotificationSent()
            return Result.success()
        }

        return try {
            val rec = apiService.recommendMedicalFact(
                SmartRecommendRequest(
                    studiedTopics = history.take(8).map {
                        StudiedTopicSummaryDto(it.topicTitleEnglish, it.subject)
                    },
                    preferredSubjects = preferredSubjects
                )
            )
            postEducationalNotification(
                notifId = rec.titleEnglish.hashCode(),
                deepLinkNotifId = "recommended",
                title = rec.titleArabic,
                body = rec.factPreviewArabic
            )
            settingsDataStore.recordNotificationSent()
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    private suspend fun drainPendingOfflineSync() {
        val pending = offlineVault.getAllPendingSync()
        pending.forEach { task ->
            try {
                when (task.kind) {
                    "flashcard_toggle" -> {
                        val payload = json.decodeFromString<PendingFlashcardSyncPayload>(task.payloadJson)
                        apiService.patchFlashcard(
                            task.targetId,
                            PatchFlashcardRequest(
                                mastered = payload.mastered,
                                incrementReview = true,
                                easeFactor = payload.easeFactor,
                                intervalDays = payload.intervalDays,
                                repetitions = payload.repetitions,
                                nextReviewAt = payload.nextReviewAt,
                                lastReviewedAt = payload.lastReviewedAt
                            )
                        )
                    }
                    "quiz_completed" -> {
                        repository.saveStudiedTopic(
                            topicTitleArabic = "اختبار MCQ محفوظ",
                            topicTitleEnglish = task.targetId,
                            subject = "Internal Medicine",
                            sourceFeature = "mcq",
                            summaryFactArabic = task.payloadJson,
                            fullExplanationArabic = task.payloadJson,
                            forceEnableConsent = true
                        )
                    }
                }
                offlineVault.removeSyncTask(task.id)
            } catch (err: Throwable) {
                offlineVault.markSyncFailed(task, err.localizedMessage ?: "Sync error")
            }
        }
    }

    private fun isWithinQuietHours(startHour: Int, endHour: Int): Boolean {
        if (startHour == endHour) return false
        val currentHour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return if (startHour < endHour) {
            currentHour in startHour until endHour
        } else {
            currentHour >= startHour || currentHour < endHour
        }
    }

    private fun postEducationalNotification(
        notifId: Int,
        deepLinkNotifId: String,
        title: String,
        body: String
    ) {
        createChannelIfNeeded(context)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("medai_target_route", "smart_memory")
            putExtra("medai_notification_id", deepLinkNotifId)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        NotificationManagerCompat.from(context).notify(notifId, notification)
    }

    companion object {
        const val CHANNEL_ID = "medai_smart_memory_channel"
        private const val WORK_NAME = "medai_smart_memory_periodic_work"

        fun createChannelIfNeeded(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "MedAI Smart Memory",
                    NotificationManager.IMPORTANCE_DEFAULT
                ).apply {
                    description = "تذكيرات التكرار المتباعد والحقائق الطبية التعليمية"
                }
                val manager = context.getSystemService(NotificationManager::class.java)
                manager?.createNotificationChannel(channel)
            }
        }

        fun schedulePeriodicReview(context: Context, frequencyHours: Int) {
            val safeHours = frequencyHours.coerceIn(1, 168).toLong()
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<SmartMemoryWorker>(safeHours, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            )
        }

        fun cancelScheduledReviews(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
        }
    }
}
