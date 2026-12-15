package com.medai.app.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.time.LocalDate
import javax.inject.Inject
import javax.inject.Singleton

private val Context.medAiDataStore: DataStore<Preferences> by preferencesDataStore(name = "medai_prefs")

data class LocalSmartMemoryPrefs(
    val activeUserId: String = "local-student",
    val consentToLearningHistory: Boolean = false,
    val notificationsPaused: Boolean = false,
    val notificationFrequencyHours: Int = 24,
    val quietHoursStart: Int = 22,
    val quietHoursEnd: Int = 7,
    val maxNotificationsPerDay: Int = 3,
    val defaultIntervalDays: Int = 1,
    val preferredSubjectsCsv: String = "Anatomy,Physiology,Histology,Biochemistry,Parasitology,Pathology,Pharmacology",
    val cachedCentralConfigJson: String = "",
    val uiLanguage: String = "ar",
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true,
    val preferredCurrency: String = "USD",
    val cachedEntitlementJson: String = ""
)

@Singleton
class SettingsDataStore @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val keyActiveUid = stringPreferencesKey("active_user_id")
    private val keyConsent = booleanPreferencesKey("consent_learning_history")
    private val keyPaused = booleanPreferencesKey("notifications_paused")
    private val keyFreqHours = intPreferencesKey("notification_frequency_hours")
    private val keyQuietStart = intPreferencesKey("quiet_hours_start")
    private val keyQuietEnd = intPreferencesKey("quiet_hours_end")
    private val keyMaxPerDay = intPreferencesKey("max_notifications_per_day")
    private val keyDefaultInterval = intPreferencesKey("default_interval_days")
    private val keySubjects = stringPreferencesKey("preferred_subjects_csv")
    private val keyConfigJson = stringPreferencesKey("cached_central_config_json")
    private val keyLastNotifDate = stringPreferencesKey("last_notif_day")
    private val keyNotifCountToday = intPreferencesKey("notif_count_today")
    private val keyLastNotifEpoch = longPreferencesKey("last_notif_epoch_ms")

    private val keyUiLanguage = stringPreferencesKey("ui_language")
    private val keyExplanationLanguage = stringPreferencesKey("explanation_language")
    private val keyTermLanguage = stringPreferencesKey("term_language")
    private val keyBilingualTerms = booleanPreferencesKey("bilingual_terms")
    private val keyPreferredCurrency = stringPreferencesKey("preferred_currency")
    private val keyEntitlementJson = stringPreferencesKey("cached_entitlement_json")

    val prefsFlow: Flow<LocalSmartMemoryPrefs> = context.medAiDataStore.data.map { p ->
        LocalSmartMemoryPrefs(
            activeUserId = p[keyActiveUid] ?: "local-student",
            consentToLearningHistory = p[keyConsent] ?: false,
            notificationsPaused = p[keyPaused] ?: false,
            notificationFrequencyHours = p[keyFreqHours] ?: 24,
            quietHoursStart = p[keyQuietStart] ?: 22,
            quietHoursEnd = p[keyQuietEnd] ?: 7,
            maxNotificationsPerDay = p[keyMaxPerDay] ?: 3,
            defaultIntervalDays = p[keyDefaultInterval] ?: 1,
            preferredSubjectsCsv = p[keySubjects]
                ?: "Anatomy,Physiology,Histology,Biochemistry,Parasitology,Pathology,Pharmacology",
            cachedCentralConfigJson = p[keyConfigJson] ?: "",
            uiLanguage = p[keyUiLanguage] ?: "ar",
            explanationLanguage = p[keyExplanationLanguage] ?: "ar",
            termLanguage = p[keyTermLanguage] ?: "en",
            bilingualTerms = p[keyBilingualTerms] ?: true,
            preferredCurrency = p[keyPreferredCurrency] ?: "USD",
            cachedEntitlementJson = p[keyEntitlementJson] ?: ""
        )
    }

    suspend fun setActiveUserId(uid: String) {
        context.medAiDataStore.edit { it[keyActiveUid] = uid }
    }

    suspend fun updateLanguagePrefs(
        uiLanguage: String? = null,
        explanationLanguage: String? = null,
        termLanguage: String? = null,
        bilingualTerms: Boolean? = null
    ) {
        context.medAiDataStore.edit { p ->
            if (uiLanguage != null) p[keyUiLanguage] = uiLanguage.trim().lowercase()
            if (explanationLanguage != null) p[keyExplanationLanguage] = explanationLanguage.trim().lowercase()
            if (termLanguage != null) p[keyTermLanguage] = termLanguage.trim().lowercase()
            if (bilingualTerms != null) p[keyBilingualTerms] = bilingualTerms
        }
    }

    suspend fun setPreferredCurrency(currency: String) {
        context.medAiDataStore.edit { it[keyPreferredCurrency] = currency.trim().uppercase() }
    }

    suspend fun saveCachedEntitlementJson(rawJson: String) {
        context.medAiDataStore.edit { it[keyEntitlementJson] = rawJson }
    }

    suspend fun updateMemorySettings(
        consent: Boolean,
        paused: Boolean,
        freqHours: Int,
        quietStart: Int,
        quietEnd: Int,
        maxPerDay: Int,
        defaultIntervalDays: Int,
        subjectsCsv: String
    ) {
        context.medAiDataStore.edit { p ->
            p[keyConsent] = consent
            p[keyPaused] = paused
            p[keyFreqHours] = freqHours.coerceIn(1, 168)
            p[keyQuietStart] = quietStart.coerceIn(0, 23)
            p[keyQuietEnd] = quietEnd.coerceIn(0, 23)
            p[keyMaxPerDay] = maxPerDay.coerceIn(1, 10)
            p[keyDefaultInterval] = defaultIntervalDays.coerceIn(1, 30)
            p[keySubjects] = subjectsCsv
        }
    }

    suspend fun saveCachedConfigJson(rawJson: String) {
        context.medAiDataStore.edit { it[keyConfigJson] = rawJson }
    }

    suspend fun canSendNotificationToday(maxPerDay: Int): Boolean {
        val today = LocalDate.now().toString()
        val data = context.medAiDataStore.data.first()
        val storedDay = data[keyLastNotifDate] ?: ""
        val countToday = if (storedDay == today) (data[keyNotifCountToday] ?: 0) else 0
        return countToday < maxPerDay.coerceIn(1, 10)
    }

    suspend fun recordNotificationSent() {
        val today = LocalDate.now().toString()
        context.medAiDataStore.edit { p ->
            val currentCount = if (p[keyLastNotifDate] == today) (p[keyNotifCountToday] ?: 0) else 0
            p[keyLastNotifDate] = today
            p[keyNotifCountToday] = currentCount + 1
            p[keyLastNotifEpoch] = System.currentTimeMillis()
        }
    }
}

/**
 * EncryptedSharedPreferences wrapper using AndroidX Security MasterKey (AES256_GCM)
 * for sensitive user session identifiers.
 */
@Singleton
class EncryptedSecureStorage @Inject constructor(
    @ApplicationContext private val context: Context
) {
    private val prefs by lazy {
        runCatching {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                "medai_secure_prefs",
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        }.getOrElse {
            context.getSharedPreferences("medai_fallback_prefs", Context.MODE_PRIVATE)
        }
    }

    fun getOrCreateGuestClientId(): String {
        val existing = prefs.getString("guest_client_id", null)
        if (!existing.isNullOrBlank()) return existing
        val generated = "android-${java.util.UUID.randomUUID().toString().take(8)}"
        prefs.edit().putString("guest_client_id", generated).apply()
        return generated
    }

    fun saveLastSignedInUid(uid: String?) {
        prefs.edit().putString("last_signed_in_uid", uid).apply()
    }
}
