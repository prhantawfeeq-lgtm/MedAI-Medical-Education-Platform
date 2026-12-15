package com.medai.app.data.repository

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.math.min

data class UserMemoryProfileEntity(
    val uid: String = "",
    val displayName: String = "طالب طب",
    val consentToLearningHistory: Boolean = false,
    val notificationsPaused: Boolean = false,
    val notificationFrequencyHours: Int = 24,
    val quietHoursStart: Int = 22,
    val quietHoursEnd: Int = 7,
    val preferredSubjects: List<String> = listOf(
        "Anatomy",
        "Physiology",
        "Histology",
        "Biochemistry",
        "Parasitology",
        "Pharmacology"
    ),
    val defaultIntervalDays: Int = 1
)

data class LearningHistoryEntity(
    val id: String = "",
    val uid: String = "",
    val topicTitleArabic: String = "",
    val topicTitleEnglish: String = "",
    val subject: String = "",
    val sourceFeature: String = "tutor",
    val summaryFactArabic: String = "",
    val fullExplanationArabic: String = "",
    val clinicalScenarioArabic: String = "",
    val questionText: String = "",
    val reviewEnabled: Boolean = true,
    val intervalDays: Int = 1,
    val easeFactor: Double = 2.5,
    val repetitions: Int = 0,
    val nextReviewAt: Long = System.currentTimeMillis(),
    val lastReviewedAt: Long = System.currentTimeMillis(),
    val mastered: Boolean = false
)

data class SmartNotificationEntity(
    val id: String = "",
    val uid: String = "",
    val type: String = "spaced_review",
    val topicId: String = "",
    val titleArabic: String = "",
    val titleEnglish: String = "",
    val factPreviewArabic: String = "",
    val fullExplanationArabic: String = "",
    val clinicalScenarioArabic: String = "",
    val subject: String = "",
    val read: Boolean = false,
    val scheduledFor: Long = System.currentTimeMillis()
)

@Singleton
class SmartMemoryRepository @Inject constructor(
    private val firestore: FirebaseFirestore,
    private val auth: FirebaseAuth
) {
    private fun userDocRef() = auth.currentUser?.uid?.let { uid ->
        firestore.collection("users").document(uid)
    }

    fun observeLearningHistory(): Flow<List<LearningHistoryEntity>> = callbackFlow {
        val uid = auth.currentUser?.uid
        val ref = userDocRef()?.collection("learningHistory")
        if (uid == null || ref == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = ref
            .whereEqualTo("uid", uid)
            .orderBy("nextReviewAt", Query.Direction.ASCENDING)
            .limit(50)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(LearningHistoryEntity::class.java)?.copy(id = doc.id)
                }.orEmpty()
                trySend(list)
            }
        awaitClose { registration.remove() }
    }

    fun observeNotifications(): Flow<List<SmartNotificationEntity>> = callbackFlow {
        val uid = auth.currentUser?.uid
        val ref = userDocRef()?.collection("smartNotifications")
        if (uid == null || ref == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = ref
            .whereEqualTo("uid", uid)
            .orderBy("scheduledFor", Query.Direction.DESCENDING)
            .limit(50)
            .addSnapshotListener { snap, err ->
                if (err != null) {
                    close(err)
                    return@addSnapshotListener
                }
                val list = snap?.documents?.mapNotNull { doc ->
                    doc.toObject(SmartNotificationEntity::class.java)?.copy(id = doc.id)
                }.orEmpty()
                trySend(list)
            }
        awaitClose { registration.remove() }
    }

    suspend fun getProfile(): UserMemoryProfileEntity? {
        val ref = userDocRef() ?: return null
        return ref.get().await().toObject(UserMemoryProfileEntity::class.java)
    }

    suspend fun updateProfile(profile: UserMemoryProfileEntity) {
        val uid = auth.currentUser?.uid ?: return
        val ref = userDocRef() ?: return
        val payload = mapOf(
            "uid" to uid,
            "displayName" to profile.displayName.take(120),
            "consentToLearningHistory" to profile.consentToLearningHistory,
            "notificationsPaused" to profile.notificationsPaused,
            "notificationFrequencyHours" to profile.notificationFrequencyHours.coerceIn(1, 168),
            "quietHoursStart" to profile.quietHoursStart.coerceIn(0, 23),
            "quietHoursEnd" to profile.quietHoursEnd.coerceIn(0, 23),
            "preferredSubjects" to profile.preferredSubjects.take(15),
            "defaultIntervalDays" to profile.defaultIntervalDays.coerceIn(1, 30),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        ref.update(payload).await()
    }

    suspend fun saveStudiedTopic(
        topicTitleArabic: String,
        topicTitleEnglish: String,
        subject: String,
        sourceFeature: String = "tutor",
        summaryFactArabic: String,
        fullExplanationArabic: String,
        clinicalScenarioArabic: String = "",
        questionText: String = "",
        forceEnableConsent: Boolean = false
    ): LearningHistoryEntity? {
        val uid = auth.currentUser?.uid ?: return null
        val userRef = userDocRef() ?: return null
        val profile = getProfile() ?: UserMemoryProfileEntity(uid = uid)
        if (!profile.consentToLearningHistory && !forceEnableConsent) {
            return null
        }
        if (!profile.consentToLearningHistory && forceEnableConsent) {
            userRef.update(
                mapOf(
                    "consentToLearningHistory" to true,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }

        val now = System.currentTimeMillis()
        val intervalDays = profile.defaultIntervalDays.coerceIn(1, 30)
        val docRef = userRef.collection("learningHistory").document("topic_$now")
        val payload = hashMapOf(
            "uid" to uid,
            "topicTitleArabic" to topicTitleArabic.take(240).ifBlank { "موضوع طبي" },
            "topicTitleEnglish" to topicTitleEnglish.take(200).ifBlank { "Medical Topic" },
            "subject" to subject.take(100).ifBlank { "Internal Medicine" },
            "sourceFeature" to sourceFeature,
            "summaryFactArabic" to summaryFactArabic.take(1500).ifBlank { topicTitleArabic.take(240) },
            "fullExplanationArabic" to fullExplanationArabic.take(8000),
            "clinicalScenarioArabic" to clinicalScenarioArabic.take(4000),
            "questionText" to questionText.take(1000),
            "reviewEnabled" to true,
            "intervalDays" to intervalDays,
            "easeFactor" to 2.5,
            "repetitions" to 0,
            "nextReviewAt" to (now + intervalDays * 24L * 60L * 60L * 1000L),
            "lastReviewedAt" to now,
            "mastered" to false,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        docRef.set(payload).await()
        return LearningHistoryEntity(
            id = docRef.id,
            uid = uid,
            topicTitleArabic = payload["topicTitleArabic"] as String,
            topicTitleEnglish = payload["topicTitleEnglish"] as String,
            subject = payload["subject"] as String,
            sourceFeature = sourceFeature,
            summaryFactArabic = payload["summaryFactArabic"] as String,
            fullExplanationArabic = payload["fullExplanationArabic"] as String,
            clinicalScenarioArabic = payload["clinicalScenarioArabic"] as String,
            questionText = payload["questionText"] as String,
            reviewEnabled = true,
            intervalDays = intervalDays,
            nextReviewAt = payload["nextReviewAt"] as Long,
            lastReviewedAt = now
        )
    }

    fun retrieveRelevantMemories(
        history: List<LearningHistoryEntity>,
        preferredSubjects: List<String>,
        queryText: String,
        maxResults: Int = 4
    ): List<LearningHistoryEntity> {
        if (history.isEmpty()) return emptyList()
        val tokens = queryText.lowercase()
            .split(Regex("[\\s،,.;:()\\-_/؟?!]+"))
            .map { it.trim() }
            .filter { it.length >= 2 }

        val scored = history
            .filter { it.reviewEnabled }
            .map { item ->
                val haystack = listOf(
                    item.topicTitleArabic,
                    item.topicTitleEnglish,
                    item.subject,
                    item.questionText,
                    item.summaryFactArabic,
                    item.fullExplanationArabic.take(1000)
                ).joinToString(" ").lowercase()

                var score = 0
                tokens.forEach { tok ->
                    if (haystack.contains(tok)) {
                        score += if (
                            item.topicTitleEnglish.lowercase().contains(tok) ||
                            item.topicTitleArabic.lowercase().contains(tok)
                        ) 4 else 2
                    }
                }
                if (preferredSubjects.contains(item.subject)) {
                    score += 1
                }
                item to score
            }
            .sortedWith(
                compareByDescending<Pair<LearningHistoryEntity, Int>> { it.second }
                    .thenByDescending { it.first.lastReviewedAt }
            )

        val strong = scored.filter { it.second >= 2 }.take(maxResults).map { it.first }
        return strong.ifEmpty { scored.take(min(2, maxResults)).map { it.first } }
    }

    suspend fun toggleTopicReviewEnabled(topicId: String, enabled: Boolean) {
        val ref = userDocRef()?.collection("learningHistory")?.document(topicId) ?: return
        ref.update(
            mapOf(
                "reviewEnabled" to enabled,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun deleteTopic(topicId: String) {
        val ref = userDocRef()?.collection("learningHistory")?.document(topicId) ?: return
        ref.delete().await()
    }

    suspend fun completeSpacedRepetitionReview(
        item: LearningHistoryEntity,
        quality: String,
        customIntervalDays: Int? = null
    ) {
        val ref = userDocRef()?.collection("learningHistory")?.document(item.id) ?: return
        val result = com.medai.app.util.Sm2Scheduler.calculateNext(
            current = com.medai.app.util.Sm2State(
                easeFactor = item.easeFactor,
                intervalDays = item.intervalDays,
                repetitions = item.repetitions
            ),
            quality = quality,
            nowMs = System.currentTimeMillis(),
            customIntervalDays = customIntervalDays
        )

        ref.update(
            mapOf(
                "intervalDays" to result.intervalDays,
                "easeFactor" to result.easeFactor,
                "repetitions" to result.repetitions,
                "nextReviewAt" to result.nextReviewAtEpochMs,
                "lastReviewedAt" to result.lastReviewedAtEpochMs,
                "mastered" to result.mastered,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun markNotificationRead(notifId: String) {
        val ref = userDocRef()?.collection("smartNotifications")?.document(notifId) ?: return
        ref.update(
            mapOf(
                "read" to true,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun deleteAllLearningHistory() {
        val uid = auth.currentUser?.uid ?: return
        val userRef = userDocRef() ?: return
        while (true) {
            val historyDocs = userRef.collection("learningHistory").whereEqualTo("uid", uid).limit(100).get().await()
            val notifDocs = userRef.collection("smartNotifications").whereEqualTo("uid", uid).limit(100).get().await()
            if (historyDocs.isEmpty && notifDocs.isEmpty) break
            val batch = firestore.batch()
            historyDocs.documents.forEach { batch.delete(it.reference) }
            notifDocs.documents.forEach { batch.delete(it.reference) }
            batch.commit().await()
        }
    }
}
