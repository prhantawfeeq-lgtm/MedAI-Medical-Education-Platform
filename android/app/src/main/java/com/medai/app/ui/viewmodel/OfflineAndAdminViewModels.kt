package com.medai.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.SavedExplanationEntity
import com.medai.app.data.local.SavedImageEntity
import com.medai.app.data.local.SavedPdfEntity
import com.medai.app.data.local.SavedSummaryEntity
import com.medai.app.data.local.SyncQueueEntity
import com.medai.app.data.remote.AddRemoteFlashcardRequest
import com.medai.app.data.remote.CentralConfigDto
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.RemoteCatalogDto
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
import javax.inject.Inject

data class OfflineVaultUiState(
    val isOnline: Boolean = true,
    val pdfs: List<SavedPdfEntity> = emptyList(),
    val explanations: List<SavedExplanationEntity> = emptyList(),
    val summaries: List<SavedSummaryEntity> = emptyList(),
    val images: List<SavedImageEntity> = emptyList(),
    val pendingSyncTasks: List<SyncQueueEntity> = emptyList()
)

@HiltViewModel
class OfflineStudyViewModel @Inject constructor(
    private val offlineVault: OfflineStudyVaultRepository,
    private val authRepository: FirebaseAuthRepository
) : ViewModel() {

    private val _uiState = MutableStateFlow(OfflineVaultUiState())
    val uiState: StateFlow<OfflineVaultUiState> = _uiState.asStateFlow()

    init {
        val uid = authRepository.currentUserId
        viewModelScope.launch { offlineVault.isOnline.collect { on -> _uiState.update { it.copy(isOnline = on) } } }
        viewModelScope.launch { offlineVault.observePdfs(uid).collect { l -> _uiState.update { it.copy(pdfs = l) } } }
        viewModelScope.launch { offlineVault.observeExplanations(uid).collect { l -> _uiState.update { it.copy(explanations = l) } } }
        viewModelScope.launch { offlineVault.observeSummaries(uid).collect { l -> _uiState.update { it.copy(summaries = l) } } }
        viewModelScope.launch { offlineVault.observeImages(uid).collect { l -> _uiState.update { it.copy(images = l) } } }
        viewModelScope.launch { offlineVault.observeSyncQueue(uid).collect { l -> _uiState.update { it.copy(pendingSyncTasks = l) } } }
    }

    fun deletePdf(id: String) = viewModelScope.launch { offlineVault.deletePdf(id) }
    fun deleteExplanation(id: String) = viewModelScope.launch { offlineVault.deleteExplanation(id) }
    fun deleteSummary(id: String) = viewModelScope.launch { offlineVault.deleteSummary(id) }
    fun deleteImage(id: String) = viewModelScope.launch { offlineVault.deleteImage(id) }
    fun triggerManualSync() = offlineVault.enqueueAutoSyncWhenConnected()
}

data class AdminCatalogUiState(
    val config: CentralConfigDto = CentralConfigDto(),
    val catalog: RemoteCatalogDto = RemoteCatalogDto(),
    val statusMessage: String? = null,
    val errorMessage: String? = null
)

@HiltViewModel
class AdminCatalogViewModel @Inject constructor(
    private val apiService: MedAiApiService,
    private val offlineVault: OfflineStudyVaultRepository,
    private val json: Json
) : ViewModel() {

    private val _uiState = MutableStateFlow(AdminCatalogUiState())
    val uiState: StateFlow<AdminCatalogUiState> = _uiState.asStateFlow()

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            runCatching {
                val cfg = apiService.getCentralConfig()
                val cat = apiService.getRemoteCatalog()
                offlineVault.putCachedJson("central_config", json.encodeToString(cfg))
                offlineVault.putCachedJson("remote_catalog", json.encodeToString(cat))
                _uiState.update { it.copy(config = cfg, catalog = cat, errorMessage = null) }
            }.onFailure {
                val cachedCfg = offlineVault.getCachedJson("central_config")
                    ?.let { runCatching { json.decodeFromString<CentralConfigDto>(it) }.getOrNull() }
                val cachedCat = offlineVault.getCachedJson("remote_catalog")
                    ?.let { runCatching { json.decodeFromString<RemoteCatalogDto>(it) }.getOrNull() }
                if (cachedCfg != null || cachedCat != null) {
                    _uiState.update {
                        it.copy(
                            config = cachedCfg ?: it.config,
                            catalog = cachedCat ?: it.catalog
                        )
                    }
                }
            }
        }
    }

    fun toggleFeatureFlag(transform: (CentralConfigDto) -> CentralConfigDto) {
        val next = transform(_uiState.value.config)
        _uiState.update { it.copy(config = next) }
        viewModelScope.launch {
            runCatching { apiService.updateCentralConfig(next) }
                .onSuccess { updated ->
                    _uiState.update { it.copy(config = updated, statusMessage = "تم تحديث Feature Flags مركزياً") }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage) }
                }
        }
    }

    fun publishRemoteFlashcard(discipline: String, frontAr: String, frontEn: String, backAr: String) {
        if (frontAr.isBlank() || backAr.isBlank()) return
        viewModelScope.launch {
            runCatching {
                apiService.addRemoteFlashcard(
                    AddRemoteFlashcardRequest(
                        discipline = discipline,
                        frontArabic = frontAr.trim(),
                        frontEnglishTerm = frontEn.trim().ifBlank { "Medical Concept" },
                        backArabic = backAr.trim()
                    )
                )
            }.onSuccess { updated ->
                _uiState.update { it.copy(catalog = updated, statusMessage = "تم نشر البطاقة في الكتالوج البعيد") }
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = err.localizedMessage) }
            }
        }
    }
}
