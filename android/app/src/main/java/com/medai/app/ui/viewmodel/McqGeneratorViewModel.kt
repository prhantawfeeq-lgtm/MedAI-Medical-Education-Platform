package com.medai.app.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.QuizHistoryEntity
import com.medai.app.data.local.SettingsDataStore
import com.medai.app.data.local.SyncQueueEntity
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.McqQuestionDto
import com.medai.app.data.remote.McqRequest
import com.medai.app.data.repository.FirebaseAuthRepository
import com.medai.app.data.repository.OfflineStudyVaultRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.concurrent.atomic.AtomicBoolean
import javax.inject.Inject

data class McqGeneratorUiState(
    val topic: String = "Pharmacology of Autonomic Nervous System",
    val sourceText: String = "",
    val pdfFileName: String = "",
    val difficulty: String = "clinical",
    val count: Int = 4,
    val questions: List<McqQuestionDto> = emptyList(),
    val selectedAnswers: Map<String, String> = emptyMap(),
    val quizHistory: List<QuizHistoryEntity> = emptyList(),
    val isLoading: Boolean = false,
    val retryStatusText: String? = null,
    val errorMessage: String? = null,
    val canRetry: Boolean = false,
    val savedOffline: Boolean = false,
    val isOnline: Boolean = true
) {
    val answeredCount: Int get() = selectedAnswers.size
    val correctCount: Int
        get() = questions.count { q ->
            val picked = selectedAnswers[q.id]
            picked != null && q.options.any { it.label == picked && it.isCorrect }
        }
}

@HiltViewModel
class McqGeneratorViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository,
    private val settingsDataStore: SettingsDataStore,
    private val json: Json
) : ViewModel() {

    private val _uiState = MutableStateFlow(McqGeneratorUiState())
    val uiState: StateFlow<McqGeneratorUiState> = _uiState.asStateFlow()

    private val inFlight = AtomicBoolean(false)
    private var pdfBytes: ByteArray? = null

    init {
        viewModelScope.launch {
            offlineVault.observeQuizHistory(authRepository.currentUserId).collect { list ->
                _uiState.update { it.copy(quizHistory = list) }
            }
        }
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    fun onTopicChanged(value: String) = _uiState.update { it.copy(topic = value) }
    fun onSourceTextChanged(value: String) = _uiState.update { it.copy(sourceText = value) }
    fun onDifficultyChanged(value: String) = _uiState.update { it.copy(difficulty = value) }
    fun onCountChanged(value: Int) = _uiState.update { it.copy(count = value) }

    fun attachPdf(context: Context, uri: Uri) {
        runCatching {
            var name = "lecture.pdf"
            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) name = cursor.getString(idx) ?: name
            }
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: throw IllegalStateException("تعذر قراءة الملف")
            pdfBytes = bytes
            _uiState.update { it.copy(pdfFileName = name, errorMessage = null) }
        }.onFailure { err ->
            _uiState.update { it.copy(errorMessage = err.localizedMessage) }
        }
    }

    fun clearPdf() {
        pdfBytes = null
        _uiState.update { it.copy(pdfFileName = "") }
    }

    fun generateMcqs() {
        val state = _uiState.value
        if (!state.isOnline) {
            _uiState.update {
                it.copy(
                    errorMessage = "توليد أسئلة MCQ يتطلب اتصالاً بالإنترنت. تم الاحتفاظ بمدخلاتك ويمكنك حل الاختبارات المحفوظة.",
                    canRetry = true
                )
            }
            return
        }
        if (pdfBytes == null && state.topic.trim().length < 2 && state.sourceText.trim().length < 20) {
            _uiState.update { it.copy(errorMessage = "يرجى إدخال موضوع طبي أو نص أو ملف PDF.") }
            return
        }
        if (!inFlight.compareAndSet(false, true)) return

        _uiState.update { it.copy(isLoading = true, errorMessage = null, canRetry = false, retryStatusText = null) }
        viewModelScope.launch {
            try {
                val base64 = pdfBytes?.let { Base64.encodeToString(it, Base64.NO_WRAP) }
                val langPrefs = runCatching { settingsDataStore.prefsFlow.first() }.getOrNull()
                val res = ApiRetryHelper.executeWithRetry(
                    maxRetries = 2,
                    onRetry = { attempt, max, code ->
                        _uiState.update {
                            it.copy(retryStatusText = "الخدمة مشغولة ($code) — إعادة المحاولة ($attempt/$max)...")
                        }
                    }
                ) {
                    apiService.generateMcqs(
                        McqRequest(
                            topic = state.topic.trim(),
                            sourceText = state.sourceText.trim(),
                            pdfBase64 = base64,
                            fileName = state.pdfFileName.ifBlank { null },
                            count = state.count,
                            difficulty = state.difficulty,
                            explanationLanguage = langPrefs?.explanationLanguage ?: "ar",
                            termLanguage = langPrefs?.termLanguage ?: "en",
                            bilingualTerms = langPrefs?.bilingualTerms ?: true
                        )
                    )
                }

                _uiState.update {
                    it.copy(
                        isLoading = false,
                        retryStatusText = null,
                        questions = res.questions,
                        selectedAnswers = emptyMap(),
                        savedOffline = false
                    )
                }
            } catch (err: Throwable) {
                val (_, arabicError) = ApiRetryHelper.mapArabicError(err)
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        retryStatusText = null,
                        errorMessage = arabicError,
                        canRetry = true
                    )
                }
            } finally {
                inFlight.set(false)
            }
        }
    }

    fun selectAnswer(questionId: String, label: String) {
        val current = _uiState.value
        val nextAnswers = current.selectedAnswers + (questionId to label)
        _uiState.update { it.copy(selectedAnswers = nextAnswers) }

        if (nextAnswers.size == current.questions.size && current.questions.isNotEmpty()) {
            saveQuizAttemptOffline(nextAnswers)
        }
    }

    fun resetQuizAnswers() {
        _uiState.update { it.copy(selectedAnswers = emptyMap()) }
    }

    fun saveQuizAttemptOffline(answersOverride: Map<String, String>? = null) {
        val state = _uiState.value
        if (state.questions.isEmpty()) return
        val finalAnswers = answersOverride ?: state.selectedAnswers
        val correct = state.questions.count { q ->
            val picked = finalAnswers[q.id]
            picked != null && q.options.any { it.label == picked && it.isCorrect }
        }
        val quizId = "quiz_${System.currentTimeMillis()}"
        viewModelScope.launch {
            offlineVault.saveQuizHistory(
                QuizHistoryEntity(
                    id = quizId,
                    userId = authRepository.currentUserId,
                    topic = state.topic.ifBlank { state.pdfFileName.ifBlank { "اختبار طبي" } },
                    difficulty = state.difficulty,
                    questionsJson = json.encodeToString(state.questions),
                    answersJson = json.encodeToString(finalAnswers),
                    correctCount = correct,
                    totalCount = state.questions.size,
                    savedAt = System.currentTimeMillis()
                )
            )
            if (finalAnswers.size == state.questions.size) {
                offlineVault.enqueueSyncTask(
                    SyncQueueEntity(
                        id = "sync_$quizId",
                        userId = authRepository.currentUserId,
                        kind = "quiz_completed",
                        targetId = state.topic,
                        payloadJson = "نتيجة اختبار ${state.topic}: $correct من ${state.questions.size}",
                        status = "pending",
                        createdAt = System.currentTimeMillis()
                    )
                )
            }
            _uiState.update { it.copy(savedOffline = true) }
        }
    }

    fun loadSavedQuiz(entity: QuizHistoryEntity) {
        runCatching {
            val qs = json.decodeFromString<List<McqQuestionDto>>(entity.questionsJson)
            val ans = json.decodeFromString<Map<String, String>>(entity.answersJson)
            _uiState.update {
                it.copy(
                    topic = entity.topic,
                    difficulty = entity.difficulty,
                    questions = qs,
                    selectedAnswers = ans,
                    savedOffline = true,
                    errorMessage = null
                )
            }
        }
    }
}
