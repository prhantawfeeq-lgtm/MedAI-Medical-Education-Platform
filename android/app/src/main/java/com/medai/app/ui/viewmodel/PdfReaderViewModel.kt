package com.medai.app.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.SavedPdfEntity
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.PdfAnalyzeRequest
import com.medai.app.data.remote.PdfAnalyzeResponse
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

data class PdfReaderUiState(
    val selectedFileName: String = "",
    val textNotes: String = "",
    val isLoading: Boolean = false,
    val retryStatusText: String? = null,
    val errorMessage: String? = null,
    val analysis: PdfAnalyzeResponse? = null,
    val savedOffline: Boolean = false,
    val offlinePdfs: List<SavedPdfEntity> = emptyList(),
    val isOnline: Boolean = true
)

@HiltViewModel
class PdfReaderViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository,
    private val smartMemoryRepository: SmartMemoryRepository,
    private val json: Json
) : ViewModel() {

    private val _uiState = MutableStateFlow(PdfReaderUiState())
    val uiState: StateFlow<PdfReaderUiState> = _uiState.asStateFlow()

    private val inFlight = AtomicBoolean(false)
    private var lastPdfBytes: ByteArray? = null

    init {
        viewModelScope.launch {
            offlineVault.observePdfs(authRepository.currentUserId).collect { list ->
                _uiState.update { it.copy(offlinePdfs = list) }
            }
        }
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    fun onTextNotesChanged(value: String) {
        _uiState.update { it.copy(textNotes = value) }
    }

    fun loadPdfUri(context: Context, uri: Uri) {
        runCatching {
            var name = "lecture.pdf"
            context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && cursor.moveToFirst()) {
                    name = cursor.getString(idx) ?: name
                }
            }
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                ?: throw IllegalStateException("تعذر قراءة الملف")
            if (bytes.size > 15 * 1024 * 1024) {
                throw IllegalArgumentException("حجم ملف PDF يتجاوز 15 ميجابايت")
            }
            lastPdfBytes = bytes
            _uiState.update {
                it.copy(selectedFileName = name, errorMessage = null, savedOffline = false)
            }
        }.onFailure { err ->
            _uiState.update { it.copy(errorMessage = err.localizedMessage ?: "تعذر قراءة ملف PDF.") }
        }
    }

    fun analyzePdfOrNotes() {
        val state = _uiState.value
        if (!state.isOnline) {
            _uiState.update { it.copy(errorMessage = "تحليل ملفات PDF يتطلب اتصالاً بالإنترنت. يمكنك فتح الملفات المحفوظة أدناه.") }
            return
        }
        if (lastPdfBytes == null && state.textNotes.trim().length < 20) {
            _uiState.update { it.copy(errorMessage = "يرجى اختيار ملف PDF أو لصق نص المحاضرة.") }
            return
        }
        if (!inFlight.compareAndSet(false, true)) return

        _uiState.update { it.copy(isLoading = true, errorMessage = null, retryStatusText = null, savedOffline = false) }
        viewModelScope.launch {
            try {
                val base64 = lastPdfBytes?.let { Base64.encodeToString(it, Base64.NO_WRAP) }
                val res = ApiRetryHelper.executeWithRetry(
                    maxRetries = 2,
                    onRetry = { attempt, max, code ->
                        _uiState.update { it.copy(retryStatusText = "إعادة المحاولة ($attempt/$max) بعد خطأ $code...") }
                    }
                ) {
                    apiService.analyzePdf(
                        PdfAnalyzeRequest(
                            pdfBase64 = base64,
                            textContent = state.textNotes.trim().ifBlank { null },
                            fileName = state.selectedFileName.ifBlank { "medical_lecture.pdf" }
                        )
                    )
                }

                _uiState.update { it.copy(isLoading = false, retryStatusText = null, analysis = res) }
                runCatching {
                    smartMemoryRepository.saveStudiedTopic(
                        topicTitleArabic = res.lectureTitleArabic,
                        topicTitleEnglish = res.lectureTitleEnglish,
                        subject = res.subjectArea,
                        sourceFeature = "pdf",
                        summaryFactArabic = res.overviewArabic,
                        fullExplanationArabic = res.sections.joinToString("\n\n") {
                            "${it.sectionTitleArabic}\n${it.detailedExplanationArabic}"
                        }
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

    fun saveCurrentOffline() {
        val analysis = _uiState.value.analysis ?: return
        viewModelScope.launch {
            val filePath = lastPdfBytes?.let { bytes ->
                offlineVault.saveBinaryFile(
                    "pdfs",
                    _uiState.value.selectedFileName.ifBlank { "lecture.pdf" },
                    bytes
                ).absolutePath
            } ?: ""
            offlineVault.savePdf(
                SavedPdfEntity(
                    id = "pdf_${System.currentTimeMillis()}",
                    userId = authRepository.currentUserId,
                    fileName = _uiState.value.selectedFileName.ifBlank { analysis.lectureTitleArabic },
                    localFilePath = filePath,
                    lectureTitleArabic = analysis.lectureTitleArabic,
                    lectureTitleEnglish = analysis.lectureTitleEnglish,
                    subjectArea = analysis.subjectArea,
                    analysisJson = json.encodeToString(analysis),
                    savedAt = System.currentTimeMillis()
                )
            )
            _uiState.update { it.copy(savedOffline = true) }
        }
    }

    fun openOfflinePdf(entity: SavedPdfEntity) {
        runCatching {
            json.decodeFromString<PdfAnalyzeResponse>(entity.analysisJson)
        }.onSuccess { decoded ->
            _uiState.update {
                it.copy(
                    selectedFileName = entity.fileName,
                    analysis = decoded,
                    savedOffline = true,
                    errorMessage = null
                )
            }
        }
    }
}
