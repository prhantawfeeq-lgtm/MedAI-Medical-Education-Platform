package com.medai.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.data.local.SettingsDataStore
import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.data.remote.ClinicalConnectionRequest
import com.medai.app.data.remote.ClinicalConnectionResponse
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.repository.FirebaseAuthRepository
import com.medai.app.data.repository.LearningHistoryEntity
import com.medai.app.data.repository.SmartMemoryRepository
import com.medai.app.data.repository.SmartNotificationEntity
import com.medai.app.data.repository.UserMemoryProfileEntity
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class SmartMemoryUiState(
    val signedInEmail: String? = null,
    val signedInName: String? = null,
    val isSignedIn: Boolean = false,
    val profile: UserMemoryProfileEntity = UserMemoryProfileEntity(),
    val maxNotificationsPerDay: Int = 3,
    val history: List<LearningHistoryEntity> = emptyList(),
    val notifications: List<SmartNotificationEntity> = emptyList(),
    val searchQuery: String = "",
    val subjectFilter: String = "ALL",
    val clinicalScenario: ClinicalConnectionResponse? = null,
    val isGeneratingClinical: Boolean = false,
    val errorMessage: String? = null
)

@HiltViewModel
class SmartMemoryViewModel @Inject constructor(
    private val repository: SmartMemoryRepository,
    private val authRepository: FirebaseAuthRepository,
    private val settingsDataStore: SettingsDataStore,
    private val apiService: MedAiApiService
) : ViewModel() {

    private val _uiState = MutableStateFlow(SmartMemoryUiState())
    val uiState: StateFlow<SmartMemoryUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            authRepository.observeAuthState().collect { user ->
                _uiState.update {
                    it.copy(
                        isSignedIn = user != null,
                        signedInEmail = user?.email,
                        signedInName = user?.displayName
                    )
                }
                if (user != null) {
                    refreshUserData()
                } else {
                    _uiState.update {
                        it.copy(history = emptyList(), notifications = emptyList())
                    }
                }
            }
        }
        viewModelScope.launch {
            settingsDataStore.prefsFlow.collect { prefs ->
                _uiState.update { it.copy(maxNotificationsPerDay = prefs.maxNotificationsPerDay) }
            }
        }
    }

    private fun refreshUserData() {
        viewModelScope.launch {
            repository.getProfile()?.let { prof ->
                _uiState.update { it.copy(profile = prof) }
            }
        }
        viewModelScope.launch {
            repository.observeLearningHistory().collect { items ->
                _uiState.update { it.copy(history = items) }
            }
        }
        viewModelScope.launch {
            repository.observeNotifications().collect { notifs ->
                _uiState.update { it.copy(notifications = notifs) }
            }
        }
    }

    fun completeGoogleSignInWithToken(idToken: String) {
        viewModelScope.launch {
            runCatching {
                authRepository.signInWithGoogleIdToken(idToken)
            }.onFailure { err ->
                _uiState.update {
                    it.copy(errorMessage = "تعذر تسجيل الدخول عبر Google: ${err.localizedMessage}")
                }
            }
        }
    }

    fun reportAuthError(message: String) {
        _uiState.update { it.copy(errorMessage = message) }
    }

    fun signOut() {
        viewModelScope.launch {
            authRepository.signOut()
        }
    }

    fun onSearchChanged(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun onSubjectFilterChanged(subject: String) {
        _uiState.update { it.copy(subjectFilter = subject) }
    }

    fun updateMaxNotificationsPerDay(maxPerDay: Int) {
        val next = maxPerDay.coerceIn(1, 10)
        _uiState.update { it.copy(maxNotificationsPerDay = next) }
        val p = _uiState.value.profile
        viewModelScope.launch {
            settingsDataStore.updateMemorySettings(
                consent = p.consentToLearningHistory,
                paused = p.notificationsPaused,
                freqHours = p.notificationFrequencyHours,
                quietStart = p.quietHoursStart,
                quietEnd = p.quietHoursEnd,
                maxPerDay = next,
                defaultIntervalDays = p.defaultIntervalDays,
                subjectsCsv = p.preferredSubjects.joinToString(",")
            )
        }
    }

    fun updateProfilePatch(transform: (UserMemoryProfileEntity) -> UserMemoryProfileEntity) {
        val next = transform(_uiState.value.profile)
        _uiState.update { it.copy(profile = next) }
        viewModelScope.launch {
            settingsDataStore.updateMemorySettings(
                consent = next.consentToLearningHistory,
                paused = next.notificationsPaused,
                freqHours = next.notificationFrequencyHours,
                quietStart = next.quietHoursStart,
                quietEnd = next.quietHoursEnd,
                maxPerDay = _uiState.value.maxNotificationsPerDay,
                defaultIntervalDays = next.defaultIntervalDays,
                subjectsCsv = next.preferredSubjects.joinToString(",")
            )
            runCatching { repository.updateProfile(next) }
                .onFailure { err ->
                    _uiState.update { it.copy(errorMessage = err.localizedMessage) }
                }
        }
    }

    fun toggleTopicReviewEnabled(topicId: String, enabled: Boolean) {
        viewModelScope.launch {
            runCatching { repository.toggleTopicReviewEnabled(topicId, enabled) }
        }
    }

    fun completeReview(item: LearningHistoryEntity, quality: String) {
        viewModelScope.launch {
            runCatching { repository.completeSpacedRepetitionReview(item, quality) }
        }
    }

    fun deleteTopic(topicId: String) {
        viewModelScope.launch {
            runCatching { repository.deleteTopic(topicId) }
        }
    }

    fun deleteAllHistory() {
        viewModelScope.launch {
            runCatching { repository.deleteAllLearningHistory() }
        }
    }

    fun markNotificationRead(notifId: String) {
        viewModelScope.launch {
            runCatching { repository.markNotificationRead(notifId) }
        }
    }

    fun generateClinicalConnection(topic: LearningHistoryEntity? = null) {
        if (_uiState.value.isGeneratingClinical) return
        val chosen = topic ?: _uiState.value.history.firstOrNull()
        val subject = chosen?.subject
            ?: _uiState.value.profile.preferredSubjects.firstOrNull()
            ?: "Internal Medicine"
        _uiState.update { it.copy(isGeneratingClinical = true, errorMessage = null) }
        viewModelScope.launch {
            runCatching {
                ApiRetryHelper.executeWithRetry(maxRetries = 2) {
                    apiService.generateClinicalConnection(
                        ClinicalConnectionRequest(
                            topicTitleArabic = chosen?.topicTitleArabic ?: "",
                            topicTitleEnglish = chosen?.topicTitleEnglish ?: "",
                            subject = subject
                        )
                    )
                }
            }.onSuccess { scenario ->
                _uiState.update { it.copy(isGeneratingClinical = false, clinicalScenario = scenario) }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isGeneratingClinical = false,
                        errorMessage = ApiRetryHelper.mapArabicError(err).second
                    )
                }
            }
        }
    }
}
