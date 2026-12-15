package com.medai.app.data.repository

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.medai.app.data.local.LocalFlashcardEntity
import com.medai.app.data.local.MedAiOfflineDao
import com.medai.app.data.local.QuizHistoryEntity
import com.medai.app.data.local.RemoteCatalogCacheEntity
import com.medai.app.data.local.SavedExplanationEntity
import com.medai.app.data.local.SavedImageEntity
import com.medai.app.data.local.SavedPdfEntity
import com.medai.app.data.local.SavedSummaryEntity
import com.medai.app.data.local.SyncQueueEntity
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.File
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Local Offline Study Vault & Sync Queue for Android backed by Room + private filesDir.
 * Persists downloaded PDFs, explanations, summaries, images, quiz history, and SM-2 flashcards
 * across restarts with per-user isolation, and triggers WorkManager sync on reconnect.
 *
 * Strictly honest: never claims local AI generates new tutor answers without internet.
 */
@Singleton
class OfflineStudyVaultRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val dao: MedAiOfflineDao
) {
    private val vaultDir = File(context.filesDir, "medai_offline_vault").apply { mkdirs() }

    private val _isOnline = MutableStateFlow(checkNetworkOnline())
    val isOnline: StateFlow<Boolean> = _isOnline.asStateFlow()

    init {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        cm?.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                _isOnline.value = true
                enqueueAutoSyncWhenConnected()
            }

            override fun onLost(network: Network) {
                _isOnline.value = checkNetworkOnline()
            }
        })
    }

    private fun checkNetworkOnline(): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
        val active = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(active) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun observePdfs(userId: String): Flow<List<SavedPdfEntity>> = dao.observePdfs(userId)
    fun observeExplanations(userId: String): Flow<List<SavedExplanationEntity>> = dao.observeExplanations(userId)
    fun observeSummaries(userId: String): Flow<List<SavedSummaryEntity>> = dao.observeSummaries(userId)
    fun observeImages(userId: String): Flow<List<SavedImageEntity>> = dao.observeImages(userId)
    fun observeQuizHistory(userId: String): Flow<List<QuizHistoryEntity>> = dao.observeQuizHistory(userId)
    fun observeFlashcards(userId: String): Flow<List<LocalFlashcardEntity>> = dao.observeFlashcards(userId)
    fun observeSyncQueue(userId: String): Flow<List<SyncQueueEntity>> = dao.observeSyncQueue(userId)

    fun saveBinaryFile(folder: String, fileName: String, bytes: ByteArray): File {
        val dir = File(vaultDir, folder).apply { mkdirs() }
        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val target = File(dir, "${System.currentTimeMillis()}_$safeName")
        target.writeBytes(bytes)
        return target
    }

    suspend fun savePdf(item: SavedPdfEntity) = dao.insertPdf(item)
    suspend fun deletePdf(id: String) = dao.deletePdf(id)

    suspend fun saveExplanation(item: SavedExplanationEntity) = dao.insertExplanation(item)
    suspend fun deleteExplanation(id: String) = dao.deleteExplanation(id)

    suspend fun saveSummary(item: SavedSummaryEntity) = dao.insertSummary(item)
    suspend fun deleteSummary(id: String) = dao.deleteSummary(id)

    suspend fun saveImage(item: SavedImageEntity) = dao.insertImage(item)
    suspend fun deleteImage(id: String) = dao.deleteImage(id)

    suspend fun saveQuizHistory(item: QuizHistoryEntity) = dao.insertQuizHistory(item)
    suspend fun deleteQuizHistory(id: String) = dao.deleteQuizHistory(id)

    suspend fun upsertFlashcards(items: List<LocalFlashcardEntity>) = dao.upsertFlashcards(items)
    suspend fun deleteLocalFlashcard(id: String) = dao.deleteFlashcard(id)

    suspend fun enqueueSyncTask(task: SyncQueueEntity) {
        dao.insertSyncTask(task)
        enqueueAutoSyncWhenConnected()
    }

    suspend fun getAllPendingSync(): List<SyncQueueEntity> = dao.getAllPendingSync()
    suspend fun removeSyncTask(id: String) = dao.deleteSyncTask(id)
    suspend fun markSyncFailed(task: SyncQueueEntity, reason: String) {
        dao.insertSyncTask(task.copy(status = "failed", errorMessage = reason))
    }

    suspend fun getCachedJson(key: String): String? = dao.getCache(key)?.payloadJson
    suspend fun putCachedJson(key: String, json: String) {
        dao.putCache(RemoteCatalogCacheEntity(cacheKey = key, payloadJson = json, updatedAt = System.currentTimeMillis()))
    }

    fun enqueueAutoSyncWhenConnected() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val request = OneTimeWorkRequestBuilder<com.medai.app.notifications.SmartMemoryWorker>()
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            "medai_offline_progress_sync",
            ExistingWorkPolicy.KEEP,
            request
        )
    }
}
