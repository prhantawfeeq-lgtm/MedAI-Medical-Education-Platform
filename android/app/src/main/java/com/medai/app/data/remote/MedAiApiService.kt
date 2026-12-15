package com.medai.app.data.remote

import kotlinx.serialization.Serializable
import okhttp3.Interceptor
import okhttp3.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

@Serializable
data class MedicalTermDto(
    val english: String,
    val arabic: String
)

@Serializable
data class MemoryContextDto(
    val topicTitleArabic: String,
    val topicTitleEnglish: String,
    val subject: String,
    val summaryFactArabic: String,
    val mastered: Boolean = false
)

@Serializable
data class TutorHistoryMessageDto(
    val role: String,
    val content: String
)

@Serializable
data class TutorRequest(
    val question: String,
    val level: String = "clinical",
    val history: List<TutorHistoryMessageDto> = emptyList(),
    val memoryContext: List<MemoryContextDto> = emptyList(),
    val preferredSubjects: List<String> = emptyList(),
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class TutorResponse(
    val topicTitleArabic: String = "",
    val topicTitleEnglish: String = "",
    val subject: String = "Internal Medicine",
    val explanationArabic: String,
    val keyTerms: List<MedicalTermDto> = emptyList(),
    val clinicalPearl: String = "",
    val referencedMemoryTopics: List<String> = emptyList()
)

@Serializable
data class PdfAnalyzeRequest(
    val pdfBase64: String? = null,
    val textContent: String? = null,
    val fileName: String,
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class PdfSectionDto(
    val sectionNumber: Int,
    val sectionTitleArabic: String,
    val sectionTitleEnglish: String,
    val detailedExplanationArabic: String,
    val keyTerms: List<MedicalTermDto> = emptyList(),
    val clinicalPearlArabic: String
)

@Serializable
data class PdfAnalyzeResponse(
    val lectureTitleArabic: String,
    val lectureTitleEnglish: String,
    val subjectArea: String,
    val overviewArabic: String,
    val sections: List<PdfSectionDto> = emptyList()
)

@Serializable
data class ImageAnalyzeRequest(
    val imageBase64: String? = null,
    val mimeType: String? = null,
    val specimenId: String? = null,
    val discipline: String,
    val question: String? = null,
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class StructureDto(
    val pinNumber: Int = 1,
    val xPercent: Float = 50f,
    val yPercent: Float = 50f,
    val nameEnglish: String,
    val nameArabic: String,
    val visualLocationArabic: String,
    val functionOrSignificanceArabic: String
)

@Serializable
data class OspeQuestionDto(
    val questionArabic: String,
    val questionEnglish: String,
    val modelAnswerArabic: String,
    val keyFindingArabic: String
)

@Serializable
data class ImageAnalyzeResponse(
    val specimenTitleArabic: String,
    val specimenTitleEnglish: String,
    val discipline: String,
    val modalityOrStain: String,
    val imageCategory: String = "real_clinical",
    val overviewArabic: String,
    val structures: List<StructureDto> = emptyList(),
    val ospeQuestions: List<OspeQuestionDto> = emptyList(),
    val examPearlsArabic: List<String> = emptyList()
)

@Serializable
data class McqRequest(
    val topic: String = "",
    val sourceText: String = "",
    val pdfBase64: String? = null,
    val fileName: String? = null,
    val count: Int = 4,
    val difficulty: String = "clinical",
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class McqOptionDto(
    val label: String,
    val textArabic: String,
    val englishHighlight: String,
    val isCorrect: Boolean,
    val explanationArabic: String
)

@Serializable
data class McqQuestionDto(
    val id: String,
    val stemArabic: String,
    val englishKeyPhrase: String,
    val systemTag: String,
    val options: List<McqOptionDto>,
    val takeawayArabic: String
)

@Serializable
data class McqResponse(
    val questions: List<McqQuestionDto>
)

@Serializable
data class SummarizeRequest(
    val textContent: String? = null,
    val pdfBase64: String? = null,
    val style: String = "structured",
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class SummarySectionDto(
    val headingArabic: String,
    val headingEnglish: String,
    val bulletPointsArabic: List<String>
)

@Serializable
data class HighYieldComparisonDto(
    val conceptEnglish: String,
    val arabicSummary: String
)

@Serializable
data class SummarizeResponse(
    val titleArabic: String,
    val titleEnglish: String,
    val learningObjectivesArabic: List<String> = emptyList(),
    val sections: List<SummarySectionDto> = emptyList(),
    val highYieldComparisons: List<HighYieldComparisonDto> = emptyList(),
    val clinicalPearlsArabic: List<String> = emptyList()
)

@Serializable
data class GenerateFlashcardsRequest(
    val topic: String = "",
    val sourceText: String = "",
    val pdfBase64: String? = null,
    val fileName: String? = null,
    val count: Int = 4,
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class GeneratedFlashcardDto(
    val frontArabic: String,
    val frontEnglishTerm: String,
    val backArabic: String,
    val hintArabic: String = "",
    val category: String = "General Medicine"
)

@Serializable
data class GenerateFlashcardsResponse(
    val cards: List<GeneratedFlashcardDto> = emptyList()
)

@Serializable
data class SaveFlashcardsRequest(
    val cards: List<GeneratedFlashcardDto>
)

@Serializable
data class ServerFlashcardDto(
    val id: String,
    val frontArabic: String,
    val frontEnglishTerm: String,
    val backArabic: String,
    val hintArabic: String = "",
    val category: String = "",
    val mastered: Boolean = false,
    val reviewCount: Int = 0,
    val easeFactor: Double = 2.5,
    val intervalDays: Int = 1,
    val repetitions: Int = 0,
    val nextReviewAt: Long = 0L,
    val lastReviewedAt: Long = 0L
)

@Serializable
data class ServerFlashcardsListResponse(
    val cards: List<ServerFlashcardDto> = emptyList()
)

@Serializable
data class PatchFlashcardRequest(
    val mastered: Boolean? = null,
    val incrementReview: Boolean = false,
    val easeFactor: Double? = null,
    val intervalDays: Int? = null,
    val repetitions: Int? = null,
    val nextReviewAt: Long? = null,
    val lastReviewedAt: Long? = null
)

@Serializable
data class VoiceAskRequest(
    val audioBase64: String? = null,
    val mimeType: String = "audio/mp4",
    val textQuestion: String? = null,
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class VoiceAskResponse(
    val transcript: String,
    val answerArabic: String,
    val spokenSummaryArabic: String,
    val keyTerms: List<MedicalTermDto> = emptyList(),
    val audioBase64: String? = null,
    val mimeType: String? = null
)

@Serializable
data class TtsRequest(
    val text: String
)

@Serializable
data class TtsResponse(
    val audioBase64: String,
    val mimeType: String = "audio/wav"
)

@Serializable
data class StudiedTopicSummaryDto(
    val topicTitleEnglish: String,
    val subject: String
)

@Serializable
data class SmartRecommendRequest(
    val studiedTopics: List<StudiedTopicSummaryDto>,
    val preferredSubjects: List<String>,
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class SmartRecommendResponse(
    val titleArabic: String,
    val titleEnglish: String,
    val subject: String,
    val factPreviewArabic: String,
    val fullExplanationArabic: String,
    val clinicalScenarioArabic: String
)

@Serializable
data class ClinicalConnectionRequest(
    val topicTitleArabic: String = "",
    val topicTitleEnglish: String = "",
    val subject: String = "Internal Medicine",
    val explanationLanguage: String = "ar",
    val termLanguage: String = "en",
    val bilingualTerms: Boolean = true
)

@Serializable
data class ClinicalConnectionResponse(
    val scenarioTitleArabic: String,
    val scenarioTitleEnglish: String,
    val subject: String,
    val patientVignetteArabic: String,
    val keyFindingsArabic: List<String>,
    val mechanismLinkArabic: String,
    val clinicalReasoningPearlArabic: String,
    val educationalBoundaryNoteArabic: String
)

@Serializable
data class IllustrationPinDto(
    val id: String,
    val xPercent: Float,
    val yPercent: Float,
    val labelEnglish: String,
    val explanationArabic: String
)

@Serializable
data class MedicalIllustrationDto(
    val id: String,
    val discipline: String,
    val titleArabic: String,
    val titleEnglish: String,
    val imageUrl: String,
    val sourceKind: String,
    val sourceName: String,
    val sourceAuthor: String? = null,
    val sourceLicense: String? = null,
    val sourceUrl: String? = null,
    val linkedParagraphSnippet: String,
    val scientificCaptionArabic: String,
    val pins: List<IllustrationPinDto> = emptyList(),
    val nonDiagnosticNoteArabic: String
)

@Serializable
data class IllustrationResolveRequest(
    val topicTitleArabic: String = "",
    val topicTitleEnglish: String = "",
    val subject: String = "",
    val paragraphText: String = "",
    val disciplineHint: String? = null
)

@Serializable
data class IllustrationResolveResponse(
    val discipline: String,
    val illustrations: List<MedicalIllustrationDto> = emptyList()
)

@Serializable
data class FeatureFlagsDto(
    val aiTutor: Boolean = true,
    val pdfReader: Boolean = true,
    val imageAnalyzer: Boolean = true,
    val mcqGenerator: Boolean = true,
    val summarizer: Boolean = true,
    val flashcardsSm2: Boolean = true,
    val voiceLearning: Boolean = true,
    val smartMemory: Boolean = true,
    val offlineStudy: Boolean = true,
    val adminCatalog: Boolean = true
)

@Serializable
data class RemoteDisciplineDto(
    val id: String,
    val labelAr: String,
    val labelEn: String,
    val enabled: Boolean = true
)

@Serializable
data class LanguageConfigDto(
    val code: String,
    val nativeName: String,
    val englishName: String,
    val direction: String = "ltr",
    val enabled: Boolean = true
)

@Serializable
data class LocalizedCurrencyPriceDto(
    val currency: String = "USD",
    val symbol: String = "$",
    val monthlyAmount: Double = 0.0,
    val yearlyAmount: Double = 0.0
)

@Serializable
data class PlayProductIdsDto(
    val monthly: String = "",
    val yearly: String = ""
)

@Serializable
data class TierFeatureEntitlementsDto(
    val aiTutor: Boolean = true,
    val pdfReader: Boolean = true,
    val imageAnalyzer: Boolean = true,
    val mcqGenerator: Boolean = true,
    val summarizer: Boolean = true,
    val flashcardsSm2: Boolean = true,
    val voiceLearning: Boolean = false,
    val smartMemory: Boolean = true,
    val clinicalConnection: Boolean = false,
    val pdfMcqAndFlashcards: Boolean = false,
    val bilingualExamMode: Boolean = true,
    val offlineSync: Boolean = true
)

@Serializable
data class SubscriptionPlanDto(
    val id: String,
    val name: Map<String, String> = emptyMap(),
    val tagline: Map<String, String> = emptyMap(),
    val monthlyUsd: Double = 0.0,
    val yearlyUsd: Double = 0.0,
    val currencyOverrides: Map<String, LocalizedCurrencyPriceDto> = emptyMap(),
    val dailyAiLimit: Int = 10,
    val dailyCostUnitLimit: Int = 18,
    val maxMcqCount: Int = 4,
    val maxFlashcardsCount: Int = 4,
    val playProductIds: PlayProductIdsDto = PlayProductIdsDto(),
    val features: TierFeatureEntitlementsDto = TierFeatureEntitlementsDto()
)

@Serializable
data class RegionalPolicyDto(
    val freeAccessCountries: List<String> = listOf("YE"),
    val yemenUnlockedTier: String = "premium",
    val travelGraceDays: Int = 30,
    val yemenDailyAiCap: Int = 120,
    val yemenDailyCostUnitCap: Int = 220
)

@Serializable
data class CountryBillingAvailabilityDto(
    val countryCode: String,
    val countryNameEn: String,
    val currency: String,
    val playBillingAvailable: Boolean,
    val freeAccessPolicyActive: Boolean,
    val supportedPaymentRails: List<String> = emptyList(),
    val note: String
)

@Serializable
data class ResolvedEntitlementDto(
    val userId: String,
    val countryCode: String,
    val countrySource: String,
    val effectiveTier: String,
    val reason: String,
    val yemenFreeAccessActive: Boolean = false,
    val travelGraceActive: Boolean = false,
    val travelGraceDaysRemaining: Int = 0,
    val travelGraceUntilIso: String? = null,
    val tamperRiskFlag: Boolean = false,
    val dailyAiLimit: Int = 10,
    val dailyCostUnitLimit: Int = 18,
    val maxMcqCount: Int = 4,
    val maxFlashcardsCount: Int = 4,
    val allowedFeatures: TierFeatureEntitlementsDto = TierFeatureEntitlementsDto(),
    val billingAvailability: CountryBillingAvailabilityDto
)

@Serializable
data class UsageQuotaDto(
    val dateKey: String,
    val requestsToday: Int = 0,
    val dailyLimit: Int = 10,
    val remainingToday: Int = 10,
    val costUnitsToday: Int = 0,
    val dailyCostUnitLimit: Int = 18,
    val estimatedUsdToday: Double = 0.0,
    val resetAtIso: String = ""
)

@Serializable
data class EntitlementMeResponse(
    val entitlement: ResolvedEntitlementDto,
    val quota: UsageQuotaDto,
    val plans: List<SubscriptionPlanDto> = emptyList(),
    val supportedLanguages: List<LanguageConfigDto> = emptyList(),
    val regionalPolicy: RegionalPolicyDto = RegionalPolicyDto()
)

@Serializable
data class GooglePlayVerifyRequest(
    val productId: String,
    val purchaseToken: String,
    val packageName: String = "com.medai.app"
)

@Serializable
data class GooglePlayVerifyResponse(
    val verified: Boolean,
    val status: String,
    val tier: String? = null,
    val message: String,
    val entitlement: ResolvedEntitlementDto? = null,
    val quota: UsageQuotaDto? = null
)

@Serializable
data class CentralConfigDto(
    val version: Int = 1,
    val minAndroidVersionCode: Int = 1,
    val educationalNoticeArabic: String = "",
    val aiRetryMaxAttempts: Int = 3,
    val aiRetryBaseDelayMs: Int = 900,
    val featureFlags: FeatureFlagsDto = FeatureFlagsDto(),
    val disciplines: List<RemoteDisciplineDto> = emptyList(),
    val supportedLanguages: List<LanguageConfigDto> = emptyList(),
    val subscriptionPlans: List<SubscriptionPlanDto> = emptyList(),
    val regionalPolicy: RegionalPolicyDto = RegionalPolicyDto(),
    val updatedAt: String = ""
)

@Serializable
data class RemoteQuestionPackDto(
    val id: String,
    val discipline: String,
    val titleArabic: String,
    val titleEnglish: String,
    val stemArabic: String,
    val options: List<McqOptionDto> = emptyList(),
    val takeawayArabic: String = "",
    val updatedAt: String = ""
)

@Serializable
data class RemoteFlashcardPackDto(
    val id: String,
    val discipline: String,
    val frontArabic: String,
    val frontEnglishTerm: String,
    val backArabic: String,
    val hintArabic: String = "",
    val updatedAt: String = ""
)

@Serializable
data class RemoteCatalogDto(
    val version: Int = 1,
    val updatedAt: String = "",
    val questionPacks: List<RemoteQuestionPackDto> = emptyList(),
    val flashcardPacks: List<RemoteFlashcardPackDto> = emptyList()
)

@Serializable
data class AddRemoteFlashcardRequest(
    val discipline: String,
    val frontArabic: String,
    val frontEnglishTerm: String,
    val backArabic: String,
    val hintArabic: String = ""
)

/**
 * Retrofit contract talking exclusively to the MedAI backend proxy.
 * Zero AI API keys are ever stored in the Android APK.
 */
interface MedAiApiService {
    @POST("api/tutor/explain")
    suspend fun askTutor(@Body request: TutorRequest): TutorResponse

    @POST("api/pdf/analyze")
    suspend fun analyzePdf(@Body request: PdfAnalyzeRequest): PdfAnalyzeResponse

    @POST("api/image/analyze")
    suspend fun analyzeMedicalImage(@Body request: ImageAnalyzeRequest): ImageAnalyzeResponse

    @POST("api/mcq/generate")
    suspend fun generateMcqs(@Body request: McqRequest): McqResponse

    @POST("api/summarize")
    suspend fun summarizeLecture(@Body request: SummarizeRequest): SummarizeResponse

    @POST("api/flashcards/generate")
    suspend fun generateFlashcards(@Body request: GenerateFlashcardsRequest): GenerateFlashcardsResponse

    @GET("api/flashcards")
    suspend fun listFlashcards(): ServerFlashcardsListResponse

    @POST("api/flashcards")
    suspend fun saveFlashcards(@Body request: SaveFlashcardsRequest): ServerFlashcardsListResponse

    @PATCH("api/flashcards/{id}")
    suspend fun patchFlashcard(
        @Path("id") id: String,
        @Body request: PatchFlashcardRequest
    ): Map<String, ServerFlashcardDto>

    @DELETE("api/flashcards/{id}")
    suspend fun deleteFlashcard(@Path("id") id: String): Map<String, Boolean>

    @POST("api/voice/ask")
    suspend fun askVoice(@Body request: VoiceAskRequest): VoiceAskResponse

    @POST("api/voice/tts")
    suspend fun synthesizeTts(@Body request: TtsRequest): TtsResponse

    @POST("api/smart-memory/recommend")
    suspend fun recommendMedicalFact(@Body request: SmartRecommendRequest): SmartRecommendResponse

    @POST("api/smart-memory/clinical-connection")
    suspend fun generateClinicalConnection(@Body request: ClinicalConnectionRequest): ClinicalConnectionResponse

    @POST("api/illustrations/resolve")
    suspend fun resolveIllustrations(@Body request: IllustrationResolveRequest): IllustrationResolveResponse

    @GET("api/config")
    suspend fun getCentralConfig(): CentralConfigDto

    @PUT("api/admin/config")
    suspend fun updateCentralConfig(@Body request: CentralConfigDto): CentralConfigDto

    @GET("api/catalog")
    suspend fun getRemoteCatalog(): RemoteCatalogDto

    @POST("api/admin/catalog/flashcards")
    suspend fun addRemoteFlashcard(@Body request: AddRemoteFlashcardRequest): RemoteCatalogDto

    @GET("api/entitlements/me")
    suspend fun getMyEntitlement(): EntitlementMeResponse

    @GET("api/billing/availability")
    suspend fun checkCountryBillingAvailability(@Query("country") country: String): CountryBillingAvailabilityDto

    @POST("api/billing/google-play/verify")
    suspend fun verifyGooglePlayPurchase(@Body request: GooglePlayVerifyRequest): GooglePlayVerifyResponse
}

class FirebaseAuthInterceptor(
    private val tokenProvider: () -> String?,
    private val userIdProvider: () -> String
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = tokenProvider()
        val userId = userIdProvider()
        val request = chain.request().newBuilder().apply {
            if (!token.isNullOrBlank()) {
                header("Authorization", "Bearer $token")
            }
            if (userId.isNotBlank()) {
                header("x-medai-user-id", userId)
            }
        }.build()
        return chain.proceed(request)
    }
}
