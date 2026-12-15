package com.medai.app.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.LocalFlashcardEntity
import com.medai.app.data.local.SettingsDataStore
import com.medai.app.data.local.SyncQueueEntity
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.GenerateFlashcardsRequest
import com.medai.app.data.remote.GeneratedFlashcardDto
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.PatchFlashcardRequest
import com.medai.app.data.remote.SaveFlashcardsRequest
import com.medai.app.data.repository.FirebaseAuthRepository
import com.medai.app.data.repository.OfflineStudyVaultRepository
import com.medai.app.util.Sm2Scheduler
import com.medai.app.util.Sm2State
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class FlashcardsUiState(
    val topicInput: String = "",
    val pdfFileName: String = "",
    val filter: String = "all", // all | due | review | mastered
    val reviewMode: Boolean = false,
    val reviewIndex: Int = 0,
    val cards: List<LocalFlashcardEntity> = emptyList(),
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val isOnline: Boolean = true
) {
    val masteredCount: Int get() = cards.count { it.mastered }
    val dueCards: List<LocalFlashcardEntity>
        get() {
            val now = System.currentTimeMillis()
            return cards.filter { it.nextReviewAt <= now }
        }
}

@HiltViewModel
class FlashcardsViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository,
    private val settingsDataStore: SettingsDataStore
) : ViewModel() {

    private val _uiState = MutableStateFlow(FlashcardsUiState())
    val uiState: StateFlow<FlashcardsUiState> = _uiState.asStateFlow()

    private var pdfBytes: ByteArray? = null

    init {
        viewModelScope.launch {
            offlineVault.observeFlashcards(authRepository.currentUserId).collect { list ->
                _uiState.update { it.copy(cards = list) }
            }
        }
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
                if (online) refreshFromServer()
            }
        }
    }

    fun onTopicChanged(value: String) = _uiState.update { it.copy(topicInput = value) }
    fun setFilter(filter: String) = _uiState.update { it.copy(filter = filter) }
    fun toggleReviewMode() = _uiState.update { it.copy(reviewMode = !it.reviewMode, reviewIndex = 0) }

    fun attachPdf(context: Context, uri: Uri) {
        runCatching {
            var name = "lecture.pdf"
            context.contentResolver.query(uri, null, null, null, null)?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && c.moveToFirst()) name = c.getString(idx) ?: name
            }
            pdfBytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            _uiState.update { it.copy(pdfFileName = name) }
        }
    }

    private fun refreshFromServer() {
        viewModelScope.launch {
            runCatching {
                val res = apiService.listFlashcards()
                val uid = authRepository.currentUserId
                val entities = res.cards.map { c ->
                    LocalFlashcardEntity(
                        id = c.id,
                        userId = uid,
                        frontArabic = c.frontArabic,
                        frontEnglishTerm = c.frontEnglishTerm,
                        backArabic = c.backArabic,
                        hintArabic = c.hintArabic,
                        category = c.category,
                        mastered = c.mastered,
                        reviewCount = c.reviewCount,
                        easeFactor = c.easeFactor,
                        intervalDays = c.intervalDays,
                        repetitions = c.repetitions,
                        nextReviewAt = c.nextReviewAt,
                        lastReviewedAt = c.lastReviewedAt,
                        createdAt = System.currentTimeMillis()
                    )
                }
                if (entities.isNotEmpty()) offlineVault.upsertFlashcards(entities)
            }
        }
    }

    fun generateFromTopicOrPdf() {
        val state = _uiState.value
        if (!state.isOnline) {
            _uiState.update { it.copy(errorMessage = "توليد البطاقات يتطلب إنترنت، ويمكنك المراجعة أو الإضافة اليدوية دون إنترنت.") }
            return
        }
        if (state.topicInput.isBlank() && pdfBytes == null) return
        _uiState.update { it.copy(isLoading = true, errorMessage = null) }
        viewModelScope.launch {
            runCatching {
                val langPrefs = runCatching { settingsDataStore.prefsFlow.first() }.getOrNull()
                val base64 = pdfBytes?.let { Base64.encodeToString(it, Base64.NO_WRAP) }
                val gen = ApiRetryHelper.executeWithRetry(maxRetries = 2) {
                    apiService.generateFlashcards(
                        GenerateFlashcardsRequest(
                            topic = state.topicInput.trim(),
                            pdfBase64 = base64,
                            fileName = state.pdfFileName.ifBlank { null },
                            count = 4,
                            explanationLanguage = langPrefs?.explanationLanguage ?: "ar",
                            termLanguage = langPrefs?.termLanguage ?: "en",
                            bilingualTerms = langPrefs?.bilingualTerms ?: true
                        )
                    )
                }
                if (gen.cards.isNotEmpty()) {
                    val saved = apiService.saveFlashcards(SaveFlashcardsRequest(gen.cards))
                    val uid = authRepository.currentUserId
                    offlineVault.upsertFlashcards(
                        saved.cards.map { c ->
                            LocalFlashcardEntity(
                                id = c.id,
                                userId = uid,
                                frontArabic = c.frontArabic,
                                frontEnglishTerm = c.frontEnglishTerm,
                                backArabic = c.backArabic,
                                hintArabic = c.hintArabic,
                                category = c.category,
                                mastered = c.mastered,
                                reviewCount = c.reviewCount,
                                easeFactor = c.easeFactor,
                                intervalDays = c.intervalDays,
                                repetitions = c.repetitions,
                                nextReviewAt = c.nextReviewAt,
                                lastReviewedAt = c.lastReviewedAt,
                                createdAt = System.currentTimeMillis()
                            )
                        }
                    )
                }
            }.onSuccess {
                pdfBytes = null
                _uiState.update { it.copy(isLoading = false, topicInput = "", pdfFileName = "") }
            }.onFailure { err ->
                _uiState.update { it.copy(isLoading = false, errorMessage = ApiRetryHelper.mapArabicError(err).second) }
            }
        }
    }

    fun addManualCard(frontAr: String, frontEn: String, backAr: String, category: String) {
        if (frontAr.isBlank() || backAr.isBlank()) return
        val uid = authRepository.currentUserId
        val now = System.currentTimeMillis()
        val localCard = LocalFlashcardEntity(
            id = "fc_$now",
            userId = uid,
            frontArabic = frontAr.trim(),
            frontEnglishTerm = frontEn.trim().ifBlank { "Medical Card" },
            backArabic = backAr.trim(),
            hintArabic = "",
            category = category.trim().ifBlank { "General Medicine" },
            mastered = false,
            reviewCount = 0,
            createdAt = now
        )
        viewModelScope.launch {
            offlineVault.upsertFlashcards(listOf(localCard))
            if (_uiState.value.isOnline) {
                runCatching {
                    apiService.saveFlashcards(
                        SaveFlashcardsRequest(
                            listOf(
                                GeneratedFlashcardDto(
                                    frontArabic = localCard.frontArabic,
                                    frontEnglishTerm = localCard.frontEnglishTerm,
                                    backArabic = localCard.backArabic,
                                    category = localCard.category
                                )
                            )
                        )
                    )
                }
            }
        }
    }

    fun reviewWithSm2(card: LocalFlashcardEntity, quality: String) {
        val next = Sm2Scheduler.calculateNext(
            current = Sm2State(card.easeFactor, card.intervalDays, card.repetitions),
            quality = quality
        )
        val updated = card.copy(
            mastered = next.mastered,
            reviewCount = card.reviewCount + 1,
            easeFactor = next.easeFactor,
            intervalDays = next.intervalDays,
            repetitions = next.repetitions,
            nextReviewAt = next.nextReviewAtEpochMs,
            lastReviewedAt = next.lastReviewedAtEpochMs
        )
        viewModelScope.launch {
            offlineVault.upsertFlashcards(listOf(updated))
            _uiState.update { it.copy(reviewIndex = it.reviewIndex + 1) }

            val synced = if (_uiState.value.isOnline) {
                runCatching {
                    apiService.patchFlashcard(
                        card.id,
                        PatchFlashcardRequest(
                            mastered = next.mastered,
                            incrementReview = true,
                            easeFactor = next.easeFactor,
                            intervalDays = next.intervalDays,
                            repetitions = next.repetitions,
                            nextReviewAt = next.nextReviewAtEpochMs,
                            lastReviewedAt = next.lastReviewedAtEpochMs
                        )
                    )
                }.isSuccess
            } else {
                false
            }

            if (!synced) {
                offlineVault.enqueueSyncTask(
                    SyncQueueEntity(
                        id = "sync_fc_${card.id}_${System.currentTimeMillis()}",
                        userId = authRepository.currentUserId,
                        kind = "flashcard_toggle",
                        targetId = card.id,
                        payloadJson = """{"mastered":${next.mastered},"easeFactor":${next.easeFactor},"intervalDays":${next.intervalDays},"repetitions":${next.repetitions},"nextReviewAt":${next.nextReviewAtEpochMs},"lastReviewedAt":${next.lastReviewedAtEpochMs}}""",
                        status = "pending",
                        createdAt = System.currentTimeMillis()
                    )
                )
            }
        }
    }

    fun deleteCard(cardId: String) {
        viewModelScope.launch {
            offlineVault.deleteLocalFlashcard(cardId)
            if (_uiState.value.isOnline) {
                runCatching { apiService.deleteFlashcard(cardId) }
            }
        }
    }
}
