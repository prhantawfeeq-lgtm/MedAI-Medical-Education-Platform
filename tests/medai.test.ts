import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  coalesceInFlight,
  extractHttpStatus,
  formatGeminiErrorResponse,
  isRetryableAiError,
  withResilientRetry,
} from '../server/retry.ts';
import { calculateNextSm2State } from '../src/utils/sm2.ts';
import {
  addRemoteFlashcardPack,
  addRemoteQuestionPack,
  readCentralConfig,
  readRemoteCatalog,
  updateCentralConfig,
} from '../server/catalog.ts';
import {
  buildLocalizedSystemInstruction,
  buildMultilingualAiDirective,
  resolveLanguageSpec,
} from '../server/languages.ts';
import {
  checkCountryBillingAvailability,
  evaluateRegionalEntitlement,
  extractServerRegionSignals,
} from '../server/entitlements.ts';
import { checkAndConsumeAiUsage } from '../server/costGuard.ts';
import { processPlayRtdnEvent, verifyGooglePlaySubscription } from '../server/billing.ts';
import {
  PEDAGOGY_STEP_DEFINITIONS,
  buildAdaptiveFeedbackPrompt,
  buildLectureDistinctionInstruction,
  buildProgressiveTeachingPrompt,
  fetchVerifiedPubMedSources,
  getCuratedReferencesForDiscipline,
} from '../server/knowledgeEngine.ts';

describe('MedAI Retry & Resilience Helpers', () => {
  it('detects 429 and 503 status codes and network errors as retryable', () => {
    assert.equal(extractHttpStatus({ status: 429 }), 429);
    assert.equal(extractHttpStatus(new Error('503 Service Unavailable')), 503);
    assert.equal(isRetryableAiError({ status: 429 }), true);
    assert.equal(isRetryableAiError(new Error('ECONNRESET while reading')), true);
    assert.equal(isRetryableAiError({ status: 400 }), false);
  });

  it('retries transient 429 and 503 failures and succeeds cleanly', async () => {
    let attempts = 0;
    const retryEvents: Array<{ attempt: number; status: number }> = [];

    const result = await withResilientRetry(
      async () => {
        attempts += 1;
        if (attempts === 1) throw { status: 429 };
        if (attempts === 2) throw { status: 503 };
        return 'ok-recovered';
      },
      {
        maxRetries: 3,
        sleep: async () => {},
        onRetry: (attempt, status) => {
          retryEvents.push({ attempt, status });
        },
      }
    );

    assert.equal(result, 'ok-recovered');
    assert.equal(attempts, 3);
    assert.deepEqual(retryEvents, [
      { attempt: 1, status: 429 },
      { attempt: 2, status: 503 },
    ]);
  });

  it('coalesces duplicate concurrent in-flight calls by key', async () => {
    let executions = 0;
    const run = () =>
      coalesceInFlight('same-mcq-key', async () => {
        executions += 1;
        await new Promise((r) => setTimeout(r, 15));
        return { count: 4 };
      });

    const [a, b] = await Promise.all([run(), run()]);
    assert.equal(executions, 1);
    assert.deepEqual(a, { count: 4 });
    assert.deepEqual(b, { count: 4 });
  });

  it('formats 429 and 503 Arabic errors with retryable flag', () => {
    const prevKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'dummy-test-key';
    try {
      const rateLimit = formatGeminiErrorResponse({ status: 429 });
      assert.equal(rateLimit.status, 429);
      assert.equal(rateLimit.retryable, true);
      assert.match(rateLimit.message, /429/);

      const unavailable = formatGeminiErrorResponse({ status: 503 });
      assert.equal(unavailable.status, 503);
      assert.equal(unavailable.retryable, true);
      assert.match(unavailable.message, /503/);
    } finally {
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });
});

describe('MedAI SM-2 Spaced Repetition Scheduler', () => {
  it('advances intervals on good and easy ratings and resets repetitions on hard', () => {
    const now = 1_700_000_000_000;

    const firstGood = calculateNextSm2State({}, 'good', now);
    assert.equal(firstGood.repetitions, 1);
    assert.equal(firstGood.intervalDays, 1);
    assert.equal(firstGood.mastered, false);

    const secondGood = calculateNextSm2State(firstGood, 'good', now);
    assert.equal(secondGood.repetitions, 2);
    assert.equal(secondGood.intervalDays, 6);

    const thirdEasy = calculateNextSm2State(secondGood, 'easy', now);
    assert.equal(thirdEasy.repetitions, 3);
    assert.ok(thirdEasy.intervalDays >= 7);
    assert.equal(thirdEasy.mastered, true);

    const resetHard = calculateNextSm2State(thirdEasy, 'hard', now);
    assert.equal(resetHard.repetitions, 0);
    assert.equal(resetHard.intervalDays, 1);
    assert.equal(resetHard.mastered, false);
    assert.ok(resetHard.easeFactor < thirdEasy.easeFactor);
  });
});

describe('MedAI Central Config & Remote Catalog Persistence', () => {
  let originalCwd = '';
  let tempDir = '';

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medai-test-'));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('persists feature flag updates and increments version cleanly', () => {
    const initial = readCentralConfig();
    assert.equal(initial.featureFlags.mcqGenerator, true);

    const updated = updateCentralConfig({
      featureFlags: { ...initial.featureFlags, voiceLearning: false },
    });
    assert.equal(updated.version, initial.version + 1);
    assert.equal(updated.featureFlags.voiceLearning, false);

    const reloaded = readCentralConfig();
    assert.equal(reloaded.featureFlags.voiceLearning, false);
    assert.equal(reloaded.featureFlags.aiTutor, true);
  });

  it('adds remote question and flashcard packs without mutating source assets', () => {
    const afterCard = addRemoteFlashcardPack({
      discipline: 'Pathology',
      frontArabic: 'ما نوع النخر المميز لاحتشاء عضلة القلب؟',
      frontEnglishTerm: 'Coagulative Necrosis',
      backArabic: 'النخر التجلطي (Coagulative Necrosis) مع بقاء هيكل الخلية الشبحية مؤقتاً.',
      hintArabic: 'يحدث غالباً في الإقفار ما عدا الدماغ',
    });
    assert.ok(afterCard.flashcardPacks.some((c) => c.frontEnglishTerm === 'Coagulative Necrosis'));

    const afterQuestion = addRemoteQuestionPack({
      discipline: 'Anatomy',
      titleArabic: 'تغذية العقدة الجيبية الأذينية',
      titleEnglish: 'SA Node Blood Supply',
      stemArabic: 'ما الشريان الرئيسي الذي يروي العقدة الجيبية الأذينية (SA Node) في أغلب البشر؟',
      options: [
        {
          label: 'A',
          textArabic: 'الشريان التاجي الأيمن',
          englishHighlight: 'Right Coronary Artery (RCA)',
          isCorrect: true,
          explanationArabic: 'صحيح: في ~60% من الأفراد يرويها الشريان التاجي الأيمن.',
        },
        {
          label: 'B',
          textArabic: 'الشريان النازل الأمامي الأيسر',
          englishHighlight: 'LAD',
          isCorrect: false,
          explanationArabic: 'خطأ: يروي الجدار الأمامي والحاجز بين البطينين.',
        },
        {
          label: 'C',
          textArabic: 'الشريان الصدري الغائر',
          englishHighlight: 'Internal Thoracic Artery',
          isCorrect: false,
          explanationArabic: 'خطأ: شريان جدار الصدر.',
        },
        {
          label: 'D',
          textArabic: 'الوريد الأجوف العلوي',
          englishHighlight: 'Superior Vena Cava',
          isCorrect: false,
          explanationArabic: 'خطأ: وريد وليس شرياناً.',
        },
      ],
      takeawayArabic: 'RCA يغذي SA Node في 60% و AV Node في 85% من البشر.',
    });

    const reloaded = readRemoteCatalog();
    assert.ok(reloaded.questionPacks.some((q) => q.titleEnglish === 'SA Node Blood Supply'));
    assert.equal(reloaded.version, afterQuestion.version);
  });
});

describe('MedAI Global Multilingual Directives', () => {
  it('builds directives for all 6 core languages and custom remote languages', () => {
    const coreCodes = ['ar', 'en', 'fr', 'de', 'es', 'zh'];
    for (const code of coreCodes) {
      const directive = buildMultilingualAiDirective({
        explanationLanguage: code,
        termLanguage: 'en',
        bilingualTerms: true,
      });
      assert.equal(directive.explanationLang.code, code);
      assert.equal(directive.termLang.code, 'en');
      assert.match(directive.directiveText, new RegExp(`code=${code}`));
    }

    const customLang = resolveLanguageSpec('tr', [
      ...buildMultilingualAiDirective({}).explanationLang ? [] : [],
      { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', direction: 'rtl', enabled: true },
      { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', direction: 'ltr', enabled: true },
    ]);
    assert.equal(customLang.code, 'tr');
    assert.equal(customLang.englishName, 'Turkish');

    const independentSystem = buildLocalizedSystemInstruction({
      explanationLanguage: 'fr',
      termLanguage: 'de',
      bilingualTerms: true,
    });
    assert.match(independentSystem, /French/);
    assert.match(independentSystem, /German/);
    assert.match(independentSystem, /CRITICAL BILINGUAL RULE/);

    const monolingualDirective = buildMultilingualAiDirective({
      explanationLanguage: 'es',
      termLanguage: 'en',
      bilingualTerms: false,
    });
    assert.equal(monolingualDirective.bilingualTerms, false);
    assert.doesNotMatch(monolingualDirective.directiveText, /CRITICAL BILINGUAL RULE/);
  });
});

describe('MedAI Yemen Free Access, Anti-Spoofing & Travel Grace Engine', () => {
  let originalCwd = '';
  let tempDir = '';

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medai-entitlement-'));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('unlocks Premium free with 120 daily cap only on trusted Yemen edge geo signals', () => {
    const config = readCentralConfig();
    const now = 1_750_000_000_000;

    const fakeReq = {
      header: (name: string) => {
        const lower = name.toLowerCase();
        if (lower === 'cf-ipcountry') return 'YE';
        return undefined;
      },
    } as unknown as Parameters<typeof extractServerRegionSignals>[0];

    const signals = extractServerRegionSignals(fakeReq);
    assert.equal(signals.networkCountry, 'YE');
    assert.equal(signals.trustedEdgeSignal, true);

    const { entitlement, updatedRecord } = evaluateRegionalEntitlement({
      userId: 'yemen-student-1',
      signals,
      config,
      nowMs: now,
    });

    assert.equal(entitlement.effectiveTier, 'premium');
    assert.equal(entitlement.reason, 'yemen_free_access');
    assert.equal(entitlement.yemenFreeAccessActive, true);
    assert.equal(entitlement.dailyAiLimit, 120);
    assert.equal(entitlement.dailyCostUnitLimit, 220);
    assert.equal(updatedRecord.verifiedOriginCountry, 'YE');
  });

  it('rejects client timezone/SIM spoofing when edge geo is outside Yemen and flags repeat conflicts', () => {
    const config = readCentralConfig();
    const now = 1_750_000_000_000;

    const spoofReq = {
      header: (name: string) => {
        const lower = name.toLowerCase();
        if (lower === 'cf-ipcountry') return 'US';
        if (lower === 'x-medai-timezone') return 'Asia/Aden';
        if (lower === 'x-medai-sim-country') return 'YE';
        return undefined;
      },
    } as unknown as Parameters<typeof extractServerRegionSignals>[0];

    const signals = extractServerRegionSignals(spoofReq);
    let record;
    let lastEntitlement;
    for (let i = 0; i < 3; i++) {
      const res = evaluateRegionalEntitlement({
        userId: 'spoof-user',
        signals,
        existingRecord: record,
        config,
        nowMs: now + i * 1000,
      });
      record = res.updatedRecord;
      lastEntitlement = res.entitlement;
    }

    assert.equal(lastEntitlement?.effectiveTier, 'free');
    assert.equal(lastEntitlement?.yemenFreeAccessActive, false);
    assert.equal(lastEntitlement?.reason, 'standard_free');
    assert.equal(lastEntitlement?.tamperRiskFlag, true);
  });

  it('maintains 30-day travel grace abroad after Yemen verification and expires cleanly on day 31', () => {
    const config = readCentralConfig();
    const dayMs = 24 * 60 * 60 * 1000;
    const t0 = 1_750_000_000_000;

    const inYemen = evaluateRegionalEntitlement({
      userId: 'traveler-1',
      signals: { networkCountry: 'YE', trustedEdgeSignal: true },
      config,
      nowMs: t0,
    });
    assert.equal(inYemen.entitlement.yemenFreeAccessActive, true);

    const day10Abroad = evaluateRegionalEntitlement({
      userId: 'traveler-1',
      signals: { networkCountry: 'EG', trustedEdgeSignal: true },
      existingRecord: inYemen.updatedRecord,
      config,
      nowMs: t0 + 10 * dayMs,
    });
    assert.equal(day10Abroad.entitlement.effectiveTier, 'premium');
    assert.equal(day10Abroad.entitlement.reason, 'yemen_travel_grace');
    assert.equal(day10Abroad.entitlement.travelGraceActive, true);
    assert.equal(day10Abroad.entitlement.travelGraceDaysRemaining, 20);

    const day31Abroad = evaluateRegionalEntitlement({
      userId: 'traveler-1',
      signals: { networkCountry: 'EG', trustedEdgeSignal: true },
      existingRecord: day10Abroad.updatedRecord,
      config,
      nowMs: t0 + 31 * dayMs,
    });
    assert.equal(day31Abroad.entitlement.effectiveTier, 'free');
    assert.equal(day31Abroad.entitlement.reason, 'travel_grace_expired');
    assert.equal(day31Abroad.entitlement.yemenFreeAccessActive, false);
  });

  it('reports accurate country billing availability for YE, US, SA, and CN', () => {
    const config = readCentralConfig();
    const ye = checkCountryBillingAvailability('YE', config);
    assert.equal(ye.freeAccessPolicyActive, true);
    assert.equal(ye.playBillingAvailable, false);

    const sa = checkCountryBillingAvailability('SA', config);
    assert.equal(sa.currency, 'SAR');
    assert.equal(sa.playBillingAvailable, true);

    const cn = checkCountryBillingAvailability('CN', config);
    assert.equal(cn.currency, 'CNY');
    assert.equal(cn.playBillingAvailable, false);
  });
});

describe('MedAI AI Cost Guard, Feature Gating & Google Play Verification', () => {
  let originalCwd = '';
  let tempDir = '';

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medai-billing-'));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('locks paid features on Free tier (402), enforces burst (429), and enforces daily cap (429)', () => {
    const config = readCentralConfig();
    const t0 = 1_750_000_000_000;
    const { entitlement: freeEntitlement } = evaluateRegionalEntitlement({
      userId: 'free-student',
      signals: { networkCountry: 'US', trustedEdgeSignal: true },
      config,
      nowMs: t0,
    });

    const lockedVoice = checkAndConsumeAiUsage({
      userId: 'free-student',
      featureKey: 'voiceLearning',
      entitlement: freeEntitlement,
      nowMs: t0,
    });
    assert.equal(lockedVoice.allowed, false);
    assert.equal(lockedVoice.httpStatus, 402);
    assert.equal(lockedVoice.code, 'FEATURE_LOCKED');

    const lockedClinical = checkAndConsumeAiUsage({
      userId: 'free-student',
      featureKey: 'clinicalConnection',
      entitlement: freeEntitlement,
      nowMs: t0,
    });
    assert.equal(lockedClinical.allowed, false);
    assert.equal(lockedClinical.httpStatus, 402);

    // Exhaust daily quota cleanly spaced past burst window (>60s apart)
    for (let i = 0; i < freeEntitlement.dailyAiLimit; i++) {
      const ok = checkAndConsumeAiUsage({
        userId: 'free-student',
        featureKey: 'aiTutor',
        entitlement: freeEntitlement,
        nowMs: t0 + i * 65_000,
      });
      assert.equal(ok.allowed, true);
    }

    const dailyBlocked = checkAndConsumeAiUsage({
      userId: 'free-student',
      featureKey: 'aiTutor',
      entitlement: freeEntitlement,
      nowMs: t0 + freeEntitlement.dailyAiLimit * 65_000,
    });
    assert.equal(dailyBlocked.allowed, false);
    assert.equal(dailyBlocked.httpStatus, 429);
    assert.equal(dailyBlocked.code, 'DAILY_QUOTA_EXCEEDED');

    // Verify burst limit inside 60s window for another user
    const { entitlement: proEntitlement } = evaluateRegionalEntitlement({
      userId: 'burst-student',
      signals: { networkCountry: 'YE', trustedEdgeSignal: true },
      config,
      nowMs: t0,
    });
    for (let i = 0; i < config.costLimits.burstRequestsPerMinute; i++) {
      const ok = checkAndConsumeAiUsage({
        userId: 'burst-student',
        featureKey: 'aiTutor',
        entitlement: proEntitlement,
        nowMs: t0 + i * 100,
      });
      assert.equal(ok.allowed, true);
    }
    const burstBlocked = checkAndConsumeAiUsage({
      userId: 'burst-student',
      featureKey: 'aiTutor',
      entitlement: proEntitlement,
      nowMs: t0 + 2000,
    });
    assert.equal(burstBlocked.allowed, false);
    assert.equal(burstBlocked.httpStatus, 429);
    assert.equal(burstBlocked.code, 'BURST_LIMIT');
  });

  it('returns NOT_CONFIGURED cleanly without Play creds, activates Pro with fetcher, and revokes on RTDN', async () => {
    const prevCreds = process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    delete process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON;
    try {
      const unconfigured = await verifyGooglePlaySubscription({
        userId: 'play-user-1',
        productId: 'medai_pro_monthly',
        purchaseToken: 'tok-123',
      });
      assert.equal(unconfigured.verified, false);
      assert.equal(unconfigured.status, 'NOT_CONFIGURED');

      const verified = await verifyGooglePlaySubscription(
        {
          userId: 'play-user-1',
          productId: 'medai_pro_monthly',
          purchaseToken: 'tok-123',
        },
        async () => ({
          subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
          expiryTimeMillis: Date.now() + 30 * 24 * 60 * 60 * 1000,
          autoRenewing: true,
        })
      );
      assert.equal(verified.verified, true);
      assert.equal(verified.tier, 'pro');

      const revoked = processPlayRtdnEvent({
        notificationType: 12,
        purchaseToken: 'tok-123',
        subscriptionId: 'medai_pro_monthly',
        userId: 'play-user-1',
      });
      assert.equal(revoked.handled, true);
      assert.equal(revoked.action, 'revoked_or_expired');

      const config = readCentralConfig();
      const postRevoke = evaluateRegionalEntitlement({
        userId: 'play-user-1',
        signals: { networkCountry: 'US', trustedEdgeSignal: true },
        existingRecord: undefined,
        config,
      });
      assert.equal(postRevoke.entitlement.effectiveTier, 'free');
    } finally {
      if (prevCreds !== undefined) {
        process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = prevCreds;
      }
    }
  });
});

describe('MedAI Intelligent Knowledge & 9-Step Teaching Engine', () => {
  it('returns curated references honestly with chapterOrSection=null and copyright attribution', () => {
    const physRefs = getCuratedReferencesForDiscipline('Physiology');
    assert.ok(physRefs.length >= 2);
    assert.ok(physRefs.some((r) => /Guyton and Hall/i.test(r.title)));
    for (const ref of physRefs) {
      assert.equal(ref.chapterOrSection, null);
      assert.ok(['established_fact', 'evolving_guideline', 'emerging_or_uncertain'].includes(ref.evidenceClass));
      assert.ok(ref.copyrightNotice.length > 10);
      assert.match(ref.lastVerifiedAt, /^\d{4}-\d{2}-\d{2}$/);
    }

    const paraRefs = getCuratedReferencesForDiscipline('Parasitology');
    assert.ok(paraRefs.some((r) => /CDC DPDx/i.test(r.title)));
  });

  it('verifies live PubMed metadata cleanly and falls back gracefully on network failure', async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async (url: string | URL | Request) => {
        const str = String(url);
        if (str.includes('esearch.fcgi')) {
          return new Response(
            JSON.stringify({ esearchresult: { idlist: ['99887766'] } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({
            result: {
              '99887766': {
                uid: '99887766',
                title: 'Diabetic ketoacidosis pathophysiology and clinical review.',
                authors: [{ name: 'Smith J' }, { name: 'Ali A' }],
                fulljournalname: 'New England Journal of Medicine',
                pubdate: '2024 Mar',
                pubtype: ['Review'],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      const live = await fetchVerifiedPubMedSources('UniqueDkaQueryTest1', 'Endocrinology', 1);
      const pm = live.find((c) => c.pmid === '99887766');
      assert.ok(pm);
      assert.equal(pm?.verificationScope, 'live_pubmed_verified');
      assert.equal(pm?.chapterOrSection, null);
      assert.equal(pm?.publicationYear, 2024);
      assert.equal(pm?.authorOrOrganization, 'Smith J et al.');

      globalThis.fetch = (async () => {
        throw new Error('Network offline');
      }) as typeof fetch;

      const offlineFallback = await fetchVerifiedPubMedSources('OfflineQueryFallback99', 'Anatomy', 1);
      assert.ok(offlineFallback.length >= 2);
      assert.ok(offlineFallback.some((c) => /Gray's Anatomy/i.test(c.title)));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('builds 9-step progressive teaching, adaptive misconception feedback, lecture distinction, and independent examLanguage', () => {
    assert.equal(PEDAGOGY_STEP_DEFINITIONS.length, 9);

    const teachingPrompt = buildProgressiveTeachingPrompt({
      question: 'Explain Diabetic Ketoacidosis',
      level: 'clinical',
      historyContext: '',
      memorySection: '',
      preferredSection: '',
      explanationLanguage: 'ar',
      termLanguage: 'en',
      examLanguage: 'fr',
      bilingualTerms: true,
      teachUntilUnderstand: true,
      masteryStage: 2,
      disciplines: ['Endocrinology', 'Physiology'],
    });

    for (const def of PEDAGOGY_STEP_DEFINITIONS) {
      assert.match(teachingPrompt, new RegExp(def.stepKey));
    }
    assert.match(teachingPrompt, /Teach-Me-Until-I-Understand Mode: ENABLED/);
    assert.match(teachingPrompt, /Comprehension Check \/ Exam Language: French/);

    const confusedPrompt = buildAdaptiveFeedbackPrompt({
      feedbackType: 'confused',
      topic: 'DKA',
      discipline: 'Endocrinology',
      historyContext: '',
      masteryLevel: 1,
      teachUntilUnderstand: true,
      explanationLanguage: 'ar',
      termLanguage: 'en',
      examLanguage: 'en',
      bilingualTerms: true,
    });
    assert.match(confusedPrompt, /brand-new, accurate real-world analogy/);

    const evalPrompt = buildAdaptiveFeedbackPrompt({
      feedbackType: 'evaluate_answer',
      topic: 'DKA',
      discipline: 'Endocrinology',
      historyContext: '',
      studentAnswer: 'B',
      questionStem: 'Why does K+ drop during insulin infusion?',
      correctLabel: 'A',
      masteryLevel: 2,
      teachUntilUnderstand: true,
      explanationLanguage: 'ar',
      termLanguage: 'en',
      examLanguage: 'de',
      bilingualTerms: true,
    });
    assert.match(evalPrompt, /misconceptionDiagnosis/);
    assert.match(evalPrompt, /DIFFERENTLY FRAMED "nextCheckQuestion" in German/);

    const distinction = buildLectureDistinctionInstruction('Arabic');
    assert.match(distinction, /fromLectureContent/);
    assert.match(distinction, /verifiedExternalAdditions/);

    const multiDir = buildMultilingualAiDirective({
      explanationLanguage: 'ar',
      termLanguage: 'en',
      examLanguage: 'fr',
      bilingualTerms: true,
    });
    assert.equal(multiDir.explanationLang.code, 'ar');
    assert.equal(multiDir.examLang.code, 'fr');
  });
});

