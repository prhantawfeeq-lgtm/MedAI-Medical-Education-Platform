package com.medai.app.ui.viewmodel

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.SavedSummaryEntity
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.SummarizeRequest
import com.medai.app.data.remote.SummarizeResponse
import com.medai.app.data.repository.FirebaseAuthRepository
import com.medai.app.data.repository.OfflineStudyVaultRepository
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

data class SummarizerUiState(
    val notesInput: String = "",
    val pdfFileName: String = "",
    val style: String = "structured",
    val isLoading: Boolean = false,
    val retryStatusText: String? = null,
    val errorMessage: String? = null,
    val summary: SummarizeResponse? = null,
    val savedOffline: Boolean = false,
    val isOnline: Boolean = true
)

@HiltViewModel
class SummarizerViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository,
    private val json: Json
) : ViewModel() {

    private val _uiState = MutableStateFlow(SummarizerUiState())
    val uiState: StateFlow<SummarizerUiState> = _uiState.asStateFlow()

    private val inFlight = AtomicBoolean(false)
    private var pdfBytes: ByteArray? = null

    init {
        viewModelScope.launch {
            offlineVault.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    fun onNotesChanged(value: String) = _uiState.update { it.copy(notesInput = value) }
    fun onStyleChanged(value: String) = _uiState.update { it.copy(style = value) }

    fun attachPdf(context: Context, uri: Uri) {
        runCatching {
            var name = "lecture.pdf"
            context.contentResolver.query(uri, null, null, null, null)?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && c.moveToFirst()) name = c.getString(idx) ?: name
            }
            pdfBytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            _uiState.update { it.copy(pdfFileName = name, errorMessage = null) }
        }
    }

    fun summarize() {
        val state = _uiState.value
        if (!state.isOnline) {
            _uiState.update { it.copy(errorMessage = "تلخيص المحاضرات يتطلب اتصالاً بالإنترنت.") }
            return
        }
        if (pdfBytes == null && state.notesInput.trim().length < 20) {
            _uiState.update { it.copy(errorMessage = "يرجى لصق نص المحاضرة أو اختيار ملف PDF.") }
            return
        }
        if (!inFlight.compareAndSet(false, true)) return

        _uiState.update { it.copy(isLoading = true, errorMessage = null, savedOffline = false) }
        viewModelScope.launch {
            try {
                val base64 = pdfBytes?.let { Base64.encodeToString(it, Base64.NO_WRAP) }
                val res = ApiRetryHelper.executeWithRetry(maxRetries = 2) {
                    apiService.summarizeLecture(
                        SummarizeRequest(
                            textContent = state.notesInput.trim().ifBlank { null },
                            pdfBase64 = base64,
                            style = state.style
                        )
                    )
                }
                _uiState.update { it.copy(isLoading = false, summary = res) }
            } catch (err: Throwable) {
                _uiState.update { it.copy(isLoading = false, errorMessage = ApiRetryHelper.mapArabicError(err).second) }
            } finally {
                inFlight.set(false)
            }
        }
    }

    fun saveOffline() {
        val summary = _uiState.value.summary ?: return
        viewModelScope.launch {
            offlineVault.saveSummary(
                SavedSummaryEntity(
                    id = "sum_${System.currentTimeMillis()}",
                    userId = authRepository.currentUserId,
                    titleArabic = summary.titleArabic,
                    titleEnglish = summary.titleEnglish,
                    summaryJson = json.encodeToString(summary),
                    savedAt = System.currentTimeMillis()
                )
            )
            _uiState.update { it.copy(savedOffline = true) }
        }
    }
}
