package com.medai.app.ui.viewmodel

import android.app.Activity
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.medai.app.billing.PlayBillingEvent
import com.medai.app.billing.PlayBillingManager
import com.medai.app.data.local.SettingsDataStore
import com.medai.app.data.remote.CountryBillingAvailabilityDto
import com.medai.app.data.remote.GooglePlayVerifyRequest
import com.medai.app.data.remote.LanguageConfigDto
import com.medai.app.data.remote.MedAiApiService
import com.medai.app.data.remote.ResolvedEntitlementDto
import com.medai.app.data.remote.SubscriptionPlanDto
import com.medai.app.data.remote.UsageQuotaDto
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ExpansionUiState(
    val uiLanguage: String = "ar",
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true,
    val selectedCurrency: String = "USD",
    val supportedLanguages: List<LanguageConfigDto> = emptyList(),
    val entitlement: ResolvedEntitlementDto? = null,
    val quota: UsageQuotaDto? = null,
    val plans: List<SubscriptionPlanDto> = emptyList(),
    val countryAvailability: CountryBillingAvailabilityDto? = null,
    val statusMessage: String? = null,
    val isLoading: Boolean = false
)

@HiltViewModel
class LanguageAndSubscriptionViewModel @Inject constructor(
    private val settingsDataStore: SettingsDataStore,
    private val apiService: MedAiApiService,
    private val playBillingManager: PlayBillingManager
) : ViewModel() {

    private val _uiState = MutableStateFlow(ExpansionUiState())
    val uiState: StateFlow<ExpansionUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            settingsDataStore.prefsFlow.collect { prefs ->
                _uiState.update {
                    it.copy(
                        uiLanguage = prefs.uiLanguage,
                        explanationLanguage = prefs.explanationLanguage,
                        termLanguage = prefs.termLanguage,
                        bilingualTerms = prefs.bilingualTerms,
                        selectedCurrency = prefs.preferredCurrency
                    )
                }
            }
        }
        viewModelScope.launch {
            playBillingManager.events.collect { event ->
                when (event) {
                    is PlayBillingEvent.PurchaseReadyForServerVerify -> {
                        verifyPurchaseWithServer(event.productId, event.purchaseToken)
                        playBillingManager.clearEvent()
                    }
                    is PlayBillingEvent.BillingError -> {
                        _uiState.update { it.copy(statusMessage = event.message) }
                        playBillingManager.clearEvent()
                    }
                    PlayBillingEvent.Idle -> Unit
                }
            }
        }
        refreshEntitlement()
    }

    fun setUiLanguage(code: String) {
        viewModelScope.launch {
            settingsDataStore.updateLanguagePrefs(uiLanguage = code)
        }
    }

    fun setExplanationLanguage(code: String) {
        viewModelScope.launch {
            settingsDataStore.updateLanguagePrefs(explanationLanguage = code)
        }
    }

    fun setTermLanguage(code: String) {
        viewModelScope.launch {
            settingsDataStore.updateLanguagePrefs(termLanguage = code)
        }
    }

    fun setBilingualTerms(enabled: Boolean) {
        viewModelScope.launch {
            settingsDataStore.updateLanguagePrefs(bilingualTerms = enabled)
        }
    }

    fun setSelectedCurrency(currency: String) {
        viewModelScope.launch {
            settingsDataStore.setPreferredCurrency(currency)
        }
    }

    fun refreshEntitlement() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, statusMessage = null) }
            runCatching {
                apiService.getMyEntitlement()
            }.onSuccess { res ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        entitlement = res.entitlement,
                        quota = res.quota,
                        plans = res.plans,
                        supportedLanguages = res.supportedLanguages
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isLoading = false, statusMessage = err.localizedMessage)
                }
            }
        }
    }

    fun checkCountryAvailability(countryCode: String) {
        viewModelScope.launch {
            runCatching {
                apiService.checkCountryBillingAvailability(countryCode.trim().uppercase())
            }.onSuccess { result ->
                _uiState.update { it.copy(countryAvailability = result) }
            }.onFailure { err ->
                _uiState.update { it.copy(statusMessage = err.localizedMessage) }
            }
        }
    }

    fun startPlaySubscriptionPurchase(activity: Activity, productId: String) {
        if (productId.isBlank()) return
        viewModelScope.launch {
            val details = playBillingManager.querySubscriptionProducts(listOf(productId))
            val target = details.firstOrNull { it.productId == productId }
            if (target == null) {
                _uiState.update {
                    it.copy(
                        statusMessage = "Product '$productId' unavailable on Play Store in current environment."
                    )
                }
                return@launch
            }
            playBillingManager.launchSubscriptionPurchase(activity, target)
        }
    }

    private fun verifyPurchaseWithServer(productId: String, purchaseToken: String) {
        viewModelScope.launch {
            runCatching {
                apiService.verifyGooglePlayPurchase(
                    GooglePlayVerifyRequest(
                        productId = productId,
                        purchaseToken = purchaseToken
                    )
                )
            }.onSuccess { res ->
                _uiState.update {
                    it.copy(
                        entitlement = res.entitlement ?: it.entitlement,
                        quota = res.quota ?: it.quota,
                        statusMessage = res.message
                    )
                }
            }.onFailure { err ->
                _uiState.update { it.copy(statusMessage = err.localizedMessage) }
            }
        }
    }
}
