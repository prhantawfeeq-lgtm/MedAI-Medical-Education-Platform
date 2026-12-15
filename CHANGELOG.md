# MedAI Change Log

All notable updates across the Backend, Web PWA, and Native Android (`com.medai.app`) modules.

## [2.3.0] - Intelligent Medical Knowledge & Teaching Engine + Virtual Patient

### Added
- **Verified Medical Knowledge & PubMed Grounding (`server/knowledgeEngine.ts`)**:
  - Added discipline-aware curriculum alignment references (`Guyton & Hall`, `Gray's Anatomy`, `Robbins`, `Harper's`, `Junqueira`, `Langman`, `Jawetz`, `Goodman & Gilman`, `OpenStax`, `CDC DPDx`, `NCBI StatPearls`, `WHO`) with `chapterOrSection = null` when exact sections aren't retrieved (never fabricated).
  - Added live NCBI PubMed E-utilities lookup (`fetchVerifiedPubMedSources`) returning real PMIDs, authors, journals, evidence classifications (`established_fact` / `evolving_guideline` / `emerging_or_uncertain`), verification timestamps, and copyright notices, rendered via `SourceVerificationPanel`.
- **9-Step Progressive Pedagogy & "Teach Me Until I Understand" Mode (`TutorScreen`, `/api/tutor/explain`, `/api/tutor/adapt`)**:
  - Structures explanations into 9 progressive stages (from scratch -> terminology -> scientific basis -> step-by-step mechanism -> concept links -> real-world analogies -> clinical correlation -> advanced exam nuance -> comprehension check).
  - Added adaptive feedback loop (`confused`, `understood`, `evaluate_answer`) diagnosing exact student misconceptions and issuing re-framed verification checks alongside an honest 3-stage comprehension progress tracker.
- **Independent Exam Language (`examLanguage`)**:
  - Decoupled exam/question language (`ar`, `en`, `fr`, `de`, `es`, `zh` + extensible languages) from UI, explanation, and terminology languages across Sidebar, `TutorScreen`, and `McqGeneratorScreen`.
- **Lecture vs External Science Transparency & Cross-Screen Tutor Handoff**:
  - Separated uploaded lecture facts (`fromLectureContent`) from verified MedAI scientific clarifications (`verifiedExternalAdditions`) in `PdfReaderScreen` and `SummarizerScreen`.
  - Added one-click "Teach Me in AI Tutor" launch buttons from `PdfReaderScreen`, `ImageAnalyzerScreen`, `McqGeneratorScreen` (wrong answers + `misconceptionHint`), `FlashcardsScreen`, `SummarizerScreen`, and `VirtualPatientScreen`.
- **Virtual Patient Clinical Simulator (`VirtualPatientScreen`, `/api/virtual-patient/*`)**:
  - Interactive history-taking, organ-system physical examination, lab/imaging test ordering, diagnosis/differential reasoning submission, 4-part clinical rubric feedback, and verified references.

## [2.2.0] - Global Multilingual, Subscriptions, Yemen Free Access & AI Cost Guard

### Added
- **6+ Language Architecture (`ar`, `en`, `fr`, `de`, `es`, `zh` + Remote Extensible Languages)**:
  - Independent UI language (`uiLanguage` with automatic `RTL`/`LTR`), AI explanation language (`explanationLanguage`), terminology language (`termLanguage`), and bilingual medical terminology toggle across Web & Android.
  - Preserves AI Tutor conversation context seamlessly when switching languages mid-session (`server/languages.ts`).
- **Global Subscription Tiers (`Free`, `Pro`, `Premium`) & Multi-Currency Pricing**:
  - Monthly/yearly subscription catalog supporting `USD`, `EUR`, `SAR`, `AED`, `EGP`, `GBP`, and `CNY` with Play Billing SKU definitions (`medai_pro_*`, `medai_premium_*`).
  - Added `/api/billing/availability`, `/api/billing/plans`, `/api/billing/google-play/verify`, `/api/billing/google-play/rtdn`, Web `SubscriptionScreen`, and Android `PlayBillingManager` (`billing-ktx:7.1.1`) + `SubscriptionAndLanguageScreens`.
- **Yemen Free Access Policy (Server-Authoritative)**:
  - Evaluates trusted edge CDN geo headers (`cf-ipcountry`, `x-appengine-country`, `x-vercel-ip-country`, `x-cloud-geo-country`) in `server/entitlements.ts` to unlock `Premium` free for eligible Yemen users (capped at `120` daily requests / `220` cost units), rejects unverified client timezone/SIM spoofing (`tamperRiskFlag`), and grants a 30-day verified travel grace period abroad.
- **AI Cost Guard & Central Admin Controls**:
  - Added per-tier feature gating (`402 FEATURE_LOCKED`), 60-second burst limiting (`429 BURST_LIMIT`), and weighted daily usage caps (`429 DAILY_QUOTA_EXCEEDED`) in `server/costGuard.ts`.
  - Upgraded Central Admin Dashboard (`ArchitectureScreen`) with remote Language Manager, Plan Price/Limit Editor, Yemen Policy & Cost Cap Editor, non-mutating Policy Simulator, and Live Cost Telemetry (`/api/admin/telemetry`).

## [2.1.0] - Future-Ready Architecture & Android Completion

### Fixed
- **MCQ & Multi-Endpoint 429/503 Resilience**:
  - Unified backend `withResilientRetry` + `coalesceInFlight` (`server/retry.ts`) across all Gemini routes (`/api/tutor/explain`, `/api/pdf/analyze`, `/api/image/analyze`, `/api/mcq/generate`, `/api/summarize`, `/api/flashcards/generate`, `/api/voice/ask`, `/api/voice/tts`).
  - Added exponential backoff + jitter + `Retry-After` parsing for HTTP `429`, `502`, `503`, `504`, and transient network errors in both Web (`src/utils/api.ts`) and Android (`ApiRetryHelper.kt`).
  - Added duplicate-submit lock (`inFlightRef`) and retained user inputs, PDF selections, and answers on failure with an Arabic retry action.
- **Voice Learning Honesty & Playback Controls**:
  - Removed non-functional controls and implemented genuine Play/Pause/Resume audio control (`Audio` / Android `MediaPlayer`) plus live spoken transcript display.

### Added
- **Medical Image Analyzer Enhancements**:
  - Added `Pathology` (`pathology_tissue_injury_1796594042910.jpg`) specimen tab alongside `Anatomy`, `Histology`, and `Parasitology`.
  - Added interactive numbered clickable structure pins (`pinNumber`, `xPercent`, `yPercent`), zoom controls, annotated/original toggle, `imageCategory` classification badges, and expandable OSPE practice questions (`ospeQuestions`) on Web & Android.
- **MCQ & Flashcards Upgrades**:
  - Added PDF lecture upload directly inside MCQ Generator and Flashcards on Web & Android.
  - Added SM-2 Spaced Repetition (`src/utils/sm2.ts` & `Sm2Scheduler.kt`) with `صعب / جيد / سهل` quality ratings, due-cards filtering, subject filters, mastery metrics, and quiz history persistence.
- **Tutor Export & Sharing**:
  - Added clipboard Copy, Web Share API / Android `ShareSheet`, and real PDF Export (CSS `@media print` on Web; `android.graphics.pdf.PdfDocument` + `FileProvider` on Android).
- **Central Feature Flags & Remote Catalog (Future-Ready)**:
  - Added `/api/config`, `/api/admin/config`, `/api/catalog`, and `/api/admin/catalog/*` (`server/catalog.ts`) wired to Web `CentralConfigContext` + Admin tab and Android `AdminCatalogScreen` + Room cache (`MIGRATION_1_2`).
- **Native Android App Completion & Play Store Readiness**:
  - Added Google Credential Manager sign-in (`GoogleIdTokenCredential` -> `GoogleAuthProvider`), `DataStore` + `EncryptedSecureStorage`, `MedAiDatabase` v2 with `MIGRATION_1_2`, `SmartMemoryWorker` respecting quiet hours & daily caps, Release ProGuard & `keystore.properties` signing support, adaptive icons, and splash screen.
- **Documentation & Tests**:
  - Added `docs/api/openapi.yaml`, `docs/schemas/DATABASE_SCHEMA.md`, `docs/PLAY_RELEASE_CHECKLIST.md`, `tests/medai.test.ts`, and `android/app/src/test/java/com/medai/app/Sm2AndRetryUnitTest.kt`.
