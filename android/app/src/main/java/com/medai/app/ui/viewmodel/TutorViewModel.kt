package com.medai.app.ui.viewmodel

import android.content.Context
import android.media.MediaPlayer
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.SavedExplanationEntity
import com.medai.app.data.local.SettingsDataStore
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.MedicalTermDto
import com.medai.app.data.remote.MemoryContextDto
import com.medai.app.data.remote.TtsRequest
import com.medai.app.data.remote.TutorHistoryMessageDto
import com.medai.app.data.remote.TutorRequest
import com.medai.app.data.repository.FirebaseAuthRepository
import com.medai.app.data.repository.LearningHistoryEntity
import com.medai.app.data.repository.OfflineStudyVaultRepository
import com.medai.app.data.repository.SmartMemoryRepository
import com.medai.app.util.TutorPdfExporter
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean
import javax.inject.Inject

data class TutorChatMessage(
    val id: String,
    val isUser: Boolean,
    val content: String,
    val topicTitleArabic: String = "",
    val topicTitleEnglish: String = "",
    val subject: String = "",
    val questionText: String = "",
    val keyTerms: List<MedicalTermDto> = emptyList(),
    val clinicalPearl: String = "",
    val referencedMemoryTopics: List<String> = emptyList(),
    val savedToMemory: Boolean = false,
    val savedOffline: Boolean = false
)

data class FailedTutorRequest(
    val question: String,
    val level: String,
    val statusCode: Int
)

data class TutorUiState(
    val questionInput: String = "",
    val level: String = "clinical",
    val useMemoryContext: Boolean = true,
    val availableMemoryCount: Int = 0,
    val isOnline: Boolean = true,
    val isLoading: Boolean = false,
    val retryStatusText: String? = null,
    val errorMessage: String? = null,
    val statusNotice: String? = null,
    val playingMessageId: String? = null,
    val failedRequest: FailedTutorRequest? = null,
    val messages: List<TutorChatMessage> = emptyList()
)

@HiltViewModel
class TutorViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val smartMemoryRepository: SmartMemoryRepository,
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository,
    private val settingsDataStore: SettingsDataStore,
    private val json: Json
) : ViewModel() {

    private val _uiState = MutableStateFlow(TutorUiState())
    val uiState: StateFlow<TutorUiState> = _uiState.asStateFlow()

    private val inFlight = AtomicBoolean(false)
    private var lastSucceededQuestion: String? = null
    private var lastSucceededAtMs: Long = 0L
    private var mediaPlayer: MediaPlayer? = null

    init {
        viewModelScope.launch {
            smartMemoryRepository.observeLearningHistory().collect { items ->
                _uiState.update { it.copy(availableMemoryCount = items.size) }
            }
        }
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    override fun onCleared() {
        mediaPlayer?.release()
        mediaPlayer = null
        super.onCleared()
    }

    fun onQuestionChanged(value: String) {
        _uiState.update { it.copy(questionInput = value) }
    }

    fun onLevelSelected(level: String) {
        if (inFlight.get()) return
        _uiState.update { it.copy(level = level) }
    }

    fun toggleMemoryContext(enabled: Boolean) {
        if (inFlight.get()) return
        _uiState.update { it.copy(useMemoryContext = enabled) }
    }

    fun clearStatusNotice() {
        _uiState.update { it.copy(statusNotice = null) }
    }

    fun submitQuestion(overrideQuestion: String? = null, isRetry: Boolean = false) {
        val currentState = _uiState.value
        val trimmed = (overrideQuestion ?: currentState.questionInput).trim()
        if (trimmed.isEmpty()) return

        if (!currentState.isOnline) {
            _uiState.update {
                it.copy(
                    errorMessage = "المعلم الطبي الذكي يتطلب اتصالاً بالإنترنت لتوليد إجابات جديدة. يمكنك مراجعة الشروحات المحفوظة من تبويب الدراسة دون إنترنت."
                )
            }
            return
        }

        if (!inFlight.compareAndSet(false, true)) return

        val now = System.currentTimeMillis()
        if (!isRetry && lastSucceededQuestion == trimmed && (now - lastSucceededAtMs) < 3000L) {
            inFlight.set(false)
            return
        }

        val activeLevel = if (isRetry && currentState.failedRequest != null) {
            currentState.failedRequest.level
        } else {
            currentState.level
        }

        val lastMessage = currentState.messages.lastOrNull()
        val shouldAppendUserBubble = !(lastMessage != null && lastMessage.isUser && lastMessage.content == trimmed)
        val historyBeforeCurrent = if (shouldAppendUserBubble) {
            currentState.messages
        } else {
            currentState.messages.dropLast(1)
        }

        _uiState.update { state ->
            val updatedMessages = if (shouldAppendUserBubble) {
                state.messages + TutorChatMessage(
                    id = "u-${System.currentTimeMillis()}",
                    isUser = true,
                    content = trimmed
                )
            } else {
                state.messages
            }
            state.copy(
                isLoading = true,
                errorMessage = null,
                failedRequest = null,
                retryStatusText = null,
                messages = updatedMessages
            )
        }

        viewModelScope.launch {
            try {
                val memoryItems: List<LearningHistoryEntity> = if (currentState.useMemoryContext) {
                    runCatching { smartMemoryRepository.observeLearningHistory().first() }.getOrDefault(emptyList())
                } else {
                    emptyList()
                }
                val profile = runCatching { smartMemoryRepository.getProfile() }.getOrNull()
                val preferredSubjects = profile?.preferredSubjects ?: emptyList()
                val relevantMemories = if (currentState.useMemoryContext) {
                    smartMemoryRepository.retrieveRelevantMemories(
                        history = memoryItems,
                        preferredSubjects = preferredSubjects,
                        queryText = trimmed
                    )
                } else {
                    emptyList()
                }

                val langPrefs = runCatching { settingsDataStore.prefsFlow.first() }.getOrNull()
                val response = ApiRetryHelper.executeWithRetry(
                    maxRetries = 2,
                    onRetry = { attempt, max, code ->
                        _uiState.update {
                            it.copy(
                                retryStatusText = "الخدمة مشغولة ($code) — جارٍ إعادة المحاولة ($attempt/$max)..."
                            )
                        }
                    }
                ) {
                    apiService.askTutor(
                        TutorRequest(
                            question = trimmed,
                            level = activeLevel,
                            history = historyBeforeCurrent.takeLast(8).map {
                                TutorHistoryMessageDto(
                                    role = if (it.isUser) "user" else "assistant",
                                    content = it.content
                                )
                            },
                            memoryContext = relevantMemories.map {
                                MemoryContextDto(
                                    topicTitleArabic = it.topicTitleArabic,
                                    topicTitleEnglish = it.topicTitleEnglish,
                                    subject = it.subject,
                                    summaryFactArabic = it.summaryFactArabic,
                                    mastered = it.mastered
                                )
                            },
                            preferredSubjects = preferredSubjects,
                            explanationLanguage = langPrefs?.explanationLanguage ?: "ar",
                            termLanguage = langPrefs?.termLanguage ?: "en",
                            bilingualTerms = langPrefs?.bilingualTerms ?: true
                        )
                    )
                }

                lastSucceededQuestion = trimmed
                lastSucceededAtMs = System.currentTimeMillis()

                val topicAr = response.topicTitleArabic.ifBlank { trimmed.take(120) }
                val topicEn = response.topicTitleEnglish.ifBlank {
                    response.keyTerms.firstOrNull()?.english ?: "Medical Concept"
                }

                val savedEntity = runCatching {
                    smartMemoryRepository.saveStudiedTopic(
                        topicTitleArabic = topicAr,
                        topicTitleEnglish = topicEn,
                        subject = response.subject,
                        sourceFeature = "tutor",
                        summaryFactArabic = response.clinicalPearl.ifBlank { response.explanationArabic.take(320) },
                        fullExplanationArabic = response.explanationArabic,
                        clinicalScenarioArabic = response.clinicalPearl,
                        questionText = trimmed
                    )
                }.getOrNull()

                _uiState.update { state ->
                    state.copy(
                        isLoading = false,
                        retryStatusText = null,
                        errorMessage = null,
                        failedRequest = null,
                        questionInput = "",
                        messages = state.messages + TutorChatMessage(
                            id = "a-${System.currentTimeMillis()}",
                            isUser = false,
                            content = response.explanationArabic,
                            topicTitleArabic = topicAr,
                            topicTitleEnglish = topicEn,
                            subject = response.subject,
                            questionText = trimmed,
                            keyTerms = response.keyTerms,
                            clinicalPearl = response.clinicalPearl,
                            referencedMemoryTopics = response.referencedMemoryTopics,
                            savedToMemory = savedEntity != null
                        )
                    )
                }
            } catch (err: Throwable) {
                val (statusCode, arabicError) = ApiRetryHelper.mapArabicError(err)
                _uiState.update { state ->
                    state.copy(
                        isLoading = false,
                        retryStatusText = null,
                        errorMessage = arabicError,
                        failedRequest = FailedTutorRequest(
                            question = trimmed,
                            level = activeLevel,
                            statusCode = statusCode
                        ),
                        questionInput = state.questionInput.ifBlank { trimmed }
                    )
                }
            } finally {
                inFlight.set(false)
            }
        }
    }

    fun retryLastQuestion() {
        val failed = _uiState.value.failedRequest ?: return
        submitQuestion(overrideQuestion = failed.question, isRetry = true)
    }

    fun saveMessageToMemory(messageId: String) {
        val msg = _uiState.value.messages.firstOrNull { it.id == messageId && !it.isUser } ?: return
        if (msg.savedToMemory) return
        viewModelScope.launch {
            val saved = runCatching {
                smartMemoryRepository.saveStudiedTopic(
                    topicTitleArabic = msg.topicTitleArabic.ifBlank { msg.questionText.take(120) },
                    topicTitleEnglish = msg.topicTitleEnglish.ifBlank { "Medical Concept" },
                    subject = msg.subject.ifBlank { "Internal Medicine" },
                    sourceFeature = "tutor",
                    summaryFactArabic = msg.clinicalPearl.ifBlank { msg.content.take(320) },
                    fullExplanationArabic = msg.content,
                    clinicalScenarioArabic = msg.clinicalPearl,
                    questionText = msg.questionText,
                    forceEnableConsent = true
                )
            }.getOrNull()

            if (saved != null) {
                _uiState.update { state ->
                    state.copy(
                        statusNotice = "تم حفظ الشرح في الذاكرة الذكية",
                        messages = state.messages.map {
                            if (it.id == messageId) it.copy(savedToMemory = true) else it
                        }
                    )
                }
            }
        }
    }

    fun saveMessageOffline(messageId: String) {
        val msg = _uiState.value.messages.firstOrNull { it.id == messageId && !it.isUser } ?: return
        if (msg.savedOffline) return
        viewModelScope.launch {
            offlineVault.saveExplanation(
                SavedExplanationEntity(
                    id = "exp_${msg.id}",
                    userId = authRepository.currentUserId,
                    question = msg.questionText,
                    topicTitleArabic = msg.topicTitleArabic.ifBlank { msg.questionText.take(120) },
                    topicTitleEnglish = msg.topicTitleEnglish,
                    subject = msg.subject,
                    explanationArabic = msg.content,
                    clinicalPearl = msg.clinicalPearl,
                    keyTermsJson = json.encodeToString(msg.keyTerms),
                    savedAt = System.currentTimeMillis()
                )
            )
            _uiState.update { state ->
                state.copy(
                    statusNotice = "تم حفظ الشرح للدراسة دون إنترنت",
                    messages = state.messages.map {
                        if (it.id == messageId) it.copy(savedOffline = true) else it
                    }
                )
            }
        }
    }

    fun exportMessageToPdf(context: Context, messageId: String) {
        val msg = _uiState.value.messages.firstOrNull { it.id == messageId && !it.isUser } ?: return
        runCatching {
            TutorPdfExporter.exportAndShareExplanation(
                context = context,
                titleArabic = msg.topicTitleArabic.ifBlank { "شرح طبي" },
                question = msg.questionText,
                explanationArabic = msg.content,
                clinicalPearl = msg.clinicalPearl
            )
        }.onSuccess {
            _uiState.update { it.copy(statusNotice = "تم تجهيز ملف PDF للمشاركة والحفظ") }
        }.onFailure { err ->
            _uiState.update { it.copy(errorMessage = "تعذر تصدير PDF: ${err.localizedMessage}") }
        }
    }

    fun speakMessage(context: Context, messageId: String) {
        val msg = _uiState.value.messages.firstOrNull { it.id == messageId && !it.isUser } ?: return
        if (_uiState.value.playingMessageId == messageId) {
            mediaPlayer?.stop()
            _uiState.update { it.copy(playingMessageId = null) }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(playingMessageId = messageId) }
            runCatching {
                ApiRetryHelper.executeWithRetry(maxRetries = 1) {
                    apiService.synthesizeTts(TtsRequest(msg.content.take(1100)))
                }
            }.onSuccess { tts ->
                val bytes = Base64.decode(tts.audioBase64, Base64.DEFAULT)
                val tempAudio = File.createTempFile("medai_tutor_", ".wav", context.cacheDir)
                tempAudio.writeBytes(bytes)
                mediaPlayer?.release()
                mediaPlayer = MediaPlayer().apply {
                    setDataSource(tempAudio.absolutePath)
                    setOnCompletionListener {
                        _uiState.update { it.copy(playingMessageId = null) }
                    }
                    prepare()
                    start()
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        playingMessageId = null,
                        errorMessage = ApiRetryHelper.mapArabicError(err).second
                    )
                }
            }
        }
    }
}
