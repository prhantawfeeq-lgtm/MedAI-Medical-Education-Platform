package com.medai.app.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.SavedImageEntity
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.ImageAnalyzeRequest
import com.medai.app.data.remote.ImageAnalyzeResponse
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.repository.FirebaseAuthRepository
import com.medai.app.data.repository.OfflineStudyVaultRepository
import com.medai.app.data.repository.SmartMemoryRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.concurrent.atomic.AtomicBoolean
import javax.inject.Inject

data class ImageAnalyzerUiState(
    val discipline: String = "anatomy",
    val selectedSpecimenId: String = "anatomy_cardiac_chambers",
    val uploadedImageBytes: ByteArray? = null,
    val uploadedImageUri: Uri? = null,
    val uploadedMimeType: String = "image/jpeg",
    val question: String = "",
    val showPins: Boolean = true,
    val selectedPinNumber: Int? = null,
    val zoomScale: Float = 1f,
    val isLoading: Boolean = false,
    val retryStatusText: String? = null,
    val errorMessage: String? = null,
    val analysis: ImageAnalyzeResponse? = null,
    val savedOffline: Boolean = false,
    val isOnline: Boolean = true
)

@HiltViewModel
class ImageAnalyzerViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository,
    private val smartMemoryRepository: SmartMemoryRepository,
    private val json: Json
) : ViewModel() {

    private val _uiState = MutableStateFlow(ImageAnalyzerUiState())
    val uiState: StateFlow<ImageAnalyzerUiState> = _uiState.asStateFlow()

    private val inFlight = AtomicBoolean(false)

    init {
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    fun selectDiscipline(discipline: String) {
        val defaultSpecimen = when (discipline) {
            "histology" -> "histology_renal_corpuscle"
            "parasitology" -> "parasitology_blood_smear"
            "pathology" -> "pathology_tissue_injury"
            else -> "anatomy_cardiac_chambers"
        }
        _uiState.update {
            it.copy(
                discipline = discipline,
                selectedSpecimenId = if (it.uploadedImageBytes == null) defaultSpecimen else "",
                savedOffline = false
            )
        }
    }

    fun selectBuiltinSpecimen(specimenId: String, discipline: String) {
        _uiState.update {
            it.copy(
                discipline = discipline,
                selectedSpecimenId = specimenId,
                uploadedImageBytes = null,
                uploadedImageUri = null,
                savedOffline = false,
                selectedPinNumber = null
            )
        }
    }

    fun onQuestionChanged(value: String) {
        _uiState.update { it.copy(question = value) }
    }

    fun togglePins() {
        _uiState.update { it.copy(showPins = !it.showPins) }
    }

    fun selectPin(pinNumber: Int) {
        _uiState.update { it.copy(selectedPinNumber = pinNumber) }
    }

    fun adjustZoom(delta: Float) {
        _uiState.update { it.copy(zoomScale = (it.zoomScale + delta).coerceIn(1f, 2.5f)) }
    }

    fun loadPickedImage(context: Context, uri: Uri) {
        runCatching {
            val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: throw IllegalStateException("تعذر قراءة الصورة")
            _uiState.update {
                it.copy(
                    uploadedImageBytes = bytes,
                    uploadedImageUri = uri,
                    uploadedMimeType = mime,
                    selectedSpecimenId = "",
                    savedOffline = false,
                    errorMessage = null
                )
            }
        }.onFailure { err ->
            _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "تعذر تحميل الصورة.") }
        }
    }

    fun analyzeImage() {
        val state = _uiState.value
        if (!state.isOnline) {
            _uiState.update { it.copy(errorMessage = "تحليل الصور بالذكاء الاصطناعي يتطلب اتصالاً بالإنترنت.") }
            return
        }
        if (!inFlight.compareAndSet(false, true)) return

        _uiState.update {
            it.copy(isLoading = true, errorMessage = null, retryStatusText = null, savedOffline = false)
        }
        viewModelScope.launch {
            try {
                val base64 = state.uploadedImageBytes?.let { Base64.encodeToString(it, Base64.NO_WRAP) }
                val res = ApiRetryHelper.executeWithRetry(
                    maxRetries = 2,
                    onRetry = { attempt, max, code ->
                        _uiState.update { it.copy(retryStatusText = "إعادة التحليل ($attempt/$max) بعد خطأ $code...") }
                    }
                ) {
                    apiService.analyzeMedicalImage(
                        ImageAnalyzeRequest(
                            imageBase64 = base64,
                            mimeType = if (base64 != null) state.uploadedMimeType else null,
                            specimenId = if (base64 == null) state.selectedSpecimenId else null,
                            discipline = state.discipline,
                            question = state.question.trim().ifBlank { null }
                        )
                    )
                }

                _uiState.update {
                    it.copy(
                        isLoading = false,
                        retryStatusText = null,
                        analysis = res,
                        selectedPinNumber = res.structures.firstOrNull()?.pinNumber
                    )
                }
                runCatching {
                    smartMemoryRepository.saveStudiedTopic(
                        topicTitleArabic = res.specimenTitleArabic,
                        topicTitleEnglish = res.specimenTitleEnglish,
                        subject = state.discipline.replaceFirstChar { ch -> ch.uppercase() },
                        sourceFeature = "image",
                        summaryFactArabic = res.overviewArabic,
                        fullExplanationArabic = res.structures.joinToString("\n") {
                            "${it.nameArabic} (${it.nameEnglish}): ${it.functionOrSignificanceArabic}"
                        },
                        clinicalScenarioArabic = res.examPearlsArabic.firstOrNull().orEmpty()
                    )
                }
            } catch (err: Throwable) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        retryStatusText = null,
                        errorMessage = ApiRetryHelper.mapArabicError(err).second
                    )
                }
            } finally {
                inFlight.set(false)
            }
        }
    }

    fun saveOffline() {
        val state = _uiState.value
        val analysis = state.analysis ?: return
        viewModelScope.launch {
            val localPath = state.uploadedImageBytes?.let { bytes ->
                offlineVault.saveBinaryFile("images", "specimen_${System.currentTimeMillis()}.jpg", bytes).absolutePath
            } ?: ""
            offlineVault.saveImage(
                SavedImageEntity(
                    id = "img_${System.currentTimeMillis()}",
                    userId = authRepository.currentUserId,
                    titleArabic = analysis.specimenTitleArabic,
                    titleEnglish = analysis.specimenTitleEnglish,
                    discipline = analysis.discipline,
                    imageCategory = analysis.imageCategory,
                    localImagePath = localPath,
                    analysisJson = json.encodeToString(analysis),
                    savedAt = System.currentTimeMillis()
                )
            )
            _uiState.update { it.copy(savedOffline = true) }
        }
    }
}
