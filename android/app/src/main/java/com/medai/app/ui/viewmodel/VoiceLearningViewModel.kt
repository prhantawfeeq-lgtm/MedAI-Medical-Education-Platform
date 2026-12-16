package com.medai.app.ui.viewmodel

import android.content.Context
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.os.Build
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.VoiceAskRequest
import com.medai.app.data.remote.VoiceAskResponse
import com.medai.app.data.repository.OfflineStudyVaultRepository
import com.medai.app.data.repository.SmartMemoryRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import javax.inject.Inject

data class VoiceTurnUiModel(
    val id: String,
    val response: VoiceAskResponse
)

data class VoiceLearningUiState(
    val isRecording: Boolean = false,
    val isProcessing: Boolean = false,
    val textQuestionInput: String = "",
    val playingTurnId: String? = null,
    val isAudioPlaying: Boolean = false,
    val turns: List<VoiceTurnUiModel> = emptyList(),
    val errorMessage: String? = null,
    val isOnline: Boolean = true
)

@HiltViewModel
class VoiceLearningViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val smartMemoryRepository: SmartMemoryRepository,
    private val offlineVault: OfflineStudyVaultRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(VoiceLearningUiState())
    val uiState: StateFlow<VoiceLearningUiState> = _uiState.asStateFlow()

    private var recorder: MediaRecorder? = null
    private var recordingFile: File? = null
    private var mediaPlayer: MediaPlayer? = null

    init {
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    override fun onCleared() {
        runCatching { recorder?.release() }
        runCatching { mediaPlayer?.release() }
        super.onCleared()
    }

    fun onTextQuestionChanged(value: String) {
        _uiState.update { it.copy(textQuestionInput = value) }
    }

    fun startRecording(context: Context) {
        if (!_uiState.value.isOnline) {
            _uiState.update { it.copy(errorMessage = "التعلّم الصوتي يتطلب اتصالاً بالإنترنت.") }
            return
        }
        runCatching {
            val outFile = File(context.cacheDir, "medai_voice_${System.currentTimeMillis()}.m4a")
            val r = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }
            r.setAudioSource(MediaRecorder.AudioSource.MIC)
            r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setOutputFile(outFile.absolutePath)
            r.prepare()
            r.start()
            recorder = r
            recordingFile = outFile
            _uiState.update { it.copy(isRecording = true, errorMessage = null) }
        }.onFailure {
            _uiState.update { it.copy(errorMessage = "تعذر تشغيل الميكروفون. تحقق من الإذن أو اكتب سؤالك بالأسفل.") }
        }
    }

    fun stopAndSubmitRecording(context: Context) {
        val file = recordingFile
        runCatching {
            recorder?.stop()
            recorder?.release()
        }
        recorder = null
        _uiState.update { it.copy(isRecording = false) }
        if (file == null || !file.exists()) return

        val bytes = file.readBytes()
        val base64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
        submitVoiceRequest(context, VoiceAskRequest(audioBase64 = base64, mimeType = "audio/mp4"))
    }

    fun submitTextQuestion(context: Context, overrideText: String? = null) {
        val q = (overrideText ?: _uiState.value.textQuestionInput).trim()
        if (q.isEmpty() || _uiState.value.isProcessing) return
        _uiState.update { it.copy(textQuestionInput = "") }
        submitVoiceRequest(context, VoiceAskRequest(textQuestion = q))
    }

    private fun submitVoiceRequest(context: Context, request: VoiceAskRequest) {
        _uiState.update { it.copy(isProcessing = true, errorMessage = null) }
        viewModelScope.launch {
            runCatching {
                ApiRetryHelper.executeWithRetry(maxRetries = 2) {
                    apiService.askVoice(request)
                }
            }.onSuccess { res ->
                val turn = VoiceTurnUiModel(id = "v_${System.currentTimeMillis()}", response = res)
                _uiState.update { it.copy(isProcessing = false, turns = listOf(turn) + it.turns) }
                runCatching {
                    smartMemoryRepository.saveStudiedTopic(
                        topicTitleArabic = res.transcript.take(120),
                        topicTitleEnglish = res.keyTerms.firstOrNull()?.english ?: "Voice Medical Q&A",
                        subject = "Voice Medical Learning",
                        sourceFeature = "voice",
                        summaryFactArabic = res.spokenSummaryArabic,
                        fullExplanationArabic = res.answerArabic
                    )
                }
                if (!res.audioBase64.isNullOrBlank()) {
                    togglePlayTurn(context, turn)
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isProcessing = false,
                        errorMessage = ApiRetryHelper.mapArabicError(err).second
                    )
                }
            }
        }
    }

    fun togglePlayTurn(context: Context, turn: VoiceTurnUiModel) {
        val b64 = turn.response.audioBase64 ?: return
        val currentState = _uiState.value
        if (currentState.playingTurnId == turn.id && mediaPlayer != null) {
            if (currentState.isAudioPlaying) {
                mediaPlayer?.pause()
                _uiState.update { it.copy(isAudioPlaying = false) }
            } else {
                mediaPlayer?.start()
                _uiState.update { it.copy(isAudioPlaying = true) }
            }
            return
        }

        runCatching {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            val audioFile = File(context.cacheDir, "tts_${turn.id}.wav").apply { writeBytes(bytes) }
            mediaPlayer?.release()
            mediaPlayer = MediaPlayer().apply {
                setDataSource(audioFile.absolutePath)
                setOnCompletionListener {
                    _uiState.update { it.copy(isAudioPlaying = false) }
                }
                prepare()
                start()
            }
            _uiState.update { it.copy(playingTurnId = turn.id, isAudioPlaying = true) }
        }
    }
}
