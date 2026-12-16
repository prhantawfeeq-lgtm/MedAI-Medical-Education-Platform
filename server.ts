import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { CURATED_PLATES, resolveMedicalIllustrations } from './illustrationsService.ts';
import {
  coalesceInFlight,
  formatGeminiErrorResponse,
  withResilientRetry,
} from './server/retry.ts';
import {
  addRemoteFlashcardPack,
  addRemoteQuestionPack,
  readCentralConfig,
  readRemoteCatalog,
  updateCentralConfig,
  type SubscriptionTierId,
} from './server/catalog.ts';
import {
  buildLocalizedSystemInstruction,
  buildMultilingualAiDirective,
} from './server/languages.ts';
import {
  checkCountryBillingAvailability,
  evaluateRegionalEntitlement,
  resolveRequestEntitlement,
} from './server/entitlements.ts';
import {
  buildIpAwareUserKey,
  checkAndConsumeAiUsage,
  getCostTelemetrySummary,
  getQuotaSnapshot,
} from './server/costGuard.ts';
import {
  processPlayRtdnEvent,
  verifyGooglePlaySubscription,
} from './server/billing.ts';
import {
  buildAdaptiveFeedbackPrompt,
  buildLectureDistinctionInstruction,
  buildProgressiveTeachingPrompt,
  fetchVerifiedPubMedSources,
  getCuratedReferencesForDiscipline,
  type SourceCitation,
} from './server/knowledgeEngine.ts';

const PORT = 3000;
const MODEL_TEXT = 'gemini-4-hydrogen';
const MODEL_TRANSCRIBE = 'gemini-3.5-transcribe';
const MODEL_TTS = 'gemini-3.8-flash-lite-tts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const DATA_DIR = path.resolve(process.cwd(), '.data');
const FLASHCARDS_FILE = path.join(DATA_DIR, 'flashcards.json');

interface StoredFlashcard {
  id: string;
  userId: string;
  frontArabic: string;
  frontEnglishTerm: string;
  backArabic: string;
  hintArabic: string;
  category: string;
  mastered: boolean;
  reviewCount: number;
  easeFactor?: number;
  intervalDays?: number;
  repetitions?: number;
  nextReviewAt?: number;
  lastReviewedAt?: number;
  createdAt: string;
}

const BUILTIN_SPECIMENS: Record<
  string,
  { file: string; mimeType: string; defaultLabel: string; imageCategory: 'ai_illustration' | 'educational_diagram' }
> = {
  anatomy_cardiac_chambers: {
    file: 'anatomy_cardiac_chambers_1796591084666.jpg',
    mimeType: 'image/jpeg',
    defaultLabel: 'Anatomical cross-section of the human heart chambers, valves, and great vessels',
    imageCategory: 'ai_illustration',
  },
  histology_renal_corpuscle: {
    file: 'histology_renal_corpuscle_1796591086883.jpg',
    mimeType: 'image/jpeg',
    defaultLabel: 'H&E stained renal cortex histology slide showing glomerulus, Bowman capsule, and convoluted tubules',
    imageCategory: 'ai_illustration',
  },
  parasitology_blood_smear: {
    file: 'parasitology_blood_smear_1796591086480.jpg',
    mimeType: 'image/jpeg',
    defaultLabel: 'Giemsa-stained peripheral blood smear showing Plasmodium falciparum ring-form trophozoites inside RBCs',
    imageCategory: 'ai_illustration',
  },
  pathology_tissue_injury: {
    file: 'pathology_tissue_injury_1796594042910.jpg',
    mimeType: 'image/jpeg',
    defaultLabel: 'Comparative cardiovascular pathology diagram: healthy myocardium vs atherosclerotic plaque rupture, coronary thrombus, and ischemic coagulative necrosis',
    imageCategory: 'educational_diagram',
  },
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readFlashcards(): StoredFlashcard[] {
  ensureDataDir();
  if (!fs.existsSync(FLASHCARDS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(FLASHCARDS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFlashcards(cards: StoredFlashcard[]) {
  ensureDataDir();
  fs.writeFileSync(FLASHCARDS_FILE, JSON.stringify(cards, null, 2), 'utf-8');
}

function getUserId(req: Request): string {
  const headerId = req.header('x-medai-user-id');
  if (headerId && /^[a-zA-Z0-9_-]{3,64}$/.test(headerId)) {
    return headerId;
  }
  return 'default-student';
}

function resolveAssetPath(filename: string): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'src/assets/images', filename),
    path.resolve(process.cwd(), 'dist/src/assets/images', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

function hashRequestKey(route: string, payload: unknown): string {
  return `${route}:${crypto.createHash('sha1').update(JSON.stringify(payload)).digest('hex')}`;
}

function isTransient503OrNetworkError(err: unknown): boolean {
  const formatted = formatGeminiErrorResponse(err);
  return formatted.retryable;
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
  return withResilientRetry(fn, { maxRetries });
}

function formatGeminiError(err: unknown): { status: number; message: string; retryable: boolean } {
  const formatted = formatGeminiErrorResponse(err);
  return {
    status: formatted.status,
    message: formatted.message,
    retryable: formatted.retryable,
  };
}

const MEDICAL_DISCIPLINES = [
  'Anatomy',
  'Physiology',
  'Histology',
  'Biochemistry',
  'Parasitology',
  'Pathology',
  'Pharmacology',
  'Microbiology',
  'Embryology',
  'Cardiology',
  'Nephrology',
  'Neurology',
  'Endocrinology',
  'Internal Medicine',
] as const;

function getLangConfigFromRequest(body: Record<string, unknown> | undefined) {
  const config = readCentralConfig();
  const explanationLanguage =
    typeof body?.explanationLanguage === 'string' && body.explanationLanguage.trim()
      ? body.explanationLanguage.trim().toLowerCase()
      : 'ar';
  const termLanguage =
    typeof body?.termLanguage === 'string' && body.termLanguage.trim()
      ? body.termLanguage.trim().toLowerCase()
      : 'en';
  const examLanguage =
    typeof body?.examLanguage === 'string' && body.examLanguage.trim()
      ? body.examLanguage.trim().toLowerCase()
      : explanationLanguage;
  const bilingualTerms = body?.bilingualTerms !== false;
  const directive = buildMultilingualAiDirective({
    explanationLanguage,
    termLanguage,
    examLanguage,
    bilingualTerms,
    supportedLanguages: config.supportedLanguages,
  });
  const systemInstruction = buildLocalizedSystemInstruction({
    explanationLanguage,
    termLanguage,
    examLanguage,
    bilingualTerms,
    supportedLanguages: config.supportedLanguages,
  });
  const examSystemInstruction = buildLocalizedSystemInstruction({
    explanationLanguage: examLanguage,
    termLanguage,
    examLanguage,
    bilingualTerms,
    supportedLanguages: config.supportedLanguages,
  });
  return {
    config,
    explanationLanguage: directive.explanationLang.code,
    termLanguage: directive.termLang.code,
    examLanguage: directive.examLang.code,
    bilingualTerms: directive.bilingualTerms,
    directive,
    systemInstruction,
    examSystemInstruction,
  };
}

function enforceAiEntitlementAndQuota(
  req: Request,
  res: Response,
  featureKey:
    | 'aiTutor'
    | 'pdfReader'
    | 'imageAnalyzer'
    | 'mcqGenerator'
    | 'summarizer'
    | 'flashcardsSm2'
    | 'voiceLearning'
    | 'smartMemory'
    | 'clinicalConnection'
    | 'pdfMcqAndFlashcards'
    | 'virtualPatient',
  weightOverride?: number
) {
  const userId = getUserId(req);
  const usageKey = buildIpAwareUserKey(req, userId);
  const entitlement = resolveRequestEntitlement(req, userId);
  const guard = checkAndConsumeAiUsage({
    userId: usageKey,
    featureKey,
    weightOverride,
    entitlement,
  });

  if (!guard.allowed) {
    res.status(guard.httpStatus || 429).json({
      error: guard.messageArabic || guard.messageEnglish || 'Quota limit reached.',
      code: guard.code,
      messageArabic: guard.messageArabic,
      messageEnglish: guard.messageEnglish,
      quota: guard.quota,
      entitlement,
    });
    return null;
  }

  return {
    userId,
    usageKey,
    entitlement,
    quota: guard.quota,
  };
}

const MEDICAL_SYSTEM_INSTRUCTION = buildLocalizedSystemInstruction({
  explanationLanguage: 'ar',
  termLanguage: 'en',
  bilingualTerms: true,
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'MedAI Backend Proxy',
      model: MODEL_TEXT,
      firebaseReadyArchitecture: true,
    });
  });

  // 1. AI Medical Tutor (9-Step Progressive Pedagogy, Smart Memory & Verified Citations)
  app.post('/api/tutor/explain', async (req: Request, res: Response) => {
    try {
      const {
        question,
        level = 'clinical',
        history = [],
        memoryContext = [],
        preferredSubjects = [],
        teachUntilUnderstand = false,
        masteryStage = 1,
      } = req.body as {
        question?: string;
        level?: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        memoryContext?: Array<{
          topicTitleArabic?: string;
          topicTitleEnglish?: string;
          subject?: string;
          summaryFactArabic?: string;
          mastered?: boolean;
        }>;
        preferredSubjects?: string[];
        teachUntilUnderstand?: boolean;
        masteryStage?: number;
      };

      if (!question || typeof question !== 'string' || question.trim().length < 2) {
        res.status(400).json({ error: 'يرجى كتابة سؤال طبي واضح.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'aiTutor');
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const historyContext = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
            .join('\n')
        : '';

      const safeMemories = Array.isArray(memoryContext) ? memoryContext.slice(0, 5) : [];
      const memorySection =
        safeMemories.length > 0
          ? `Student Smart Memory (previously studied medical topics for longitudinal academic reinforcement ONLY — never use to diagnose or give personal medical advice):\n${safeMemories
              .map(
                (m, idx) =>
                  `${idx + 1}. [${m.subject || 'Medicine'}] ${m.topicTitleEnglish || ''} / ${m.topicTitleArabic || ''}: ${(m.summaryFactArabic || '').slice(0, 260)}`
              )
              .join('\n')}\n`
          : '';

      const preferredSection =
        Array.isArray(preferredSubjects) && preferredSubjects.length > 0
          ? `Student preferred study disciplines: ${preferredSubjects.slice(0, 10).join(', ')}\n`
          : '';

      const prompt = buildProgressiveTeachingPrompt({
        question,
        level,
        historyContext,
        memorySection,
        preferredSection,
        explanationLanguage: langCtx.explanationLanguage,
        termLanguage: langCtx.termLanguage,
        examLanguage: langCtx.examLanguage,
        bilingualTerms: langCtx.bilingualTerms,
        supportedLanguages: langCtx.config.supportedLanguages,
        teachUntilUnderstand: Boolean(teachUntilUnderstand),
        masteryStage: Number(masteryStage) || 1,
        disciplines: MEDICAL_DISCIPLINES,
      });

      const dedupeKey = hashRequestKey('tutor', {
        question: question.trim(),
        level,
        explanationLanguage: langCtx.explanationLanguage,
        termLanguage: langCtx.termLanguage,
        examLanguage: langCtx.examLanguage,
        bilingualTerms: langCtx.bilingualTerms,
        teachUntilUnderstand: Boolean(teachUntilUnderstand),
        historyLen: Array.isArray(history) ? history.length : 0,
      });

      const [response, initialCitations] = await Promise.all([
        coalesceInFlight(dedupeKey, () =>
          withTransientRetry(() =>
            ai.models.generateContent({
              model: MODEL_TEXT,
              contents: prompt,
              config: {
                systemInstruction: langCtx.systemInstruction,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    topicTitleArabic: { type: Type.STRING },
                    topicTitleEnglish: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    explanationArabic: { type: Type.STRING },
                    pedagogySteps: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          stepNumber: { type: Type.INTEGER },
                          stepKey: { type: Type.STRING },
                          title: { type: Type.STRING },
                          content: { type: Type.STRING },
                          englishTerm: { type: Type.STRING },
                        },
                        required: ['stepNumber', 'stepKey', 'title', 'content'],
                      },
                    },
                    comprehensionCheck: {
                      type: Type.OBJECT,
                      properties: {
                        questionStem: { type: Type.STRING },
                        options: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              label: { type: Type.STRING },
                              text: { type: Type.STRING },
                            },
                            required: ['label', 'text'],
                          },
                        },
                        correctLabel: { type: Type.STRING },
                        explanation: { type: Type.STRING },
                      },
                      required: ['questionStem', 'options', 'correctLabel', 'explanation'],
                    },
                    keyTerms: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          english: { type: Type.STRING },
                          arabic: { type: Type.STRING },
                        },
                        required: ['english', 'arabic'],
                      },
                    },
                    clinicalPearl: { type: Type.STRING },
                    evidenceNote: { type: Type.STRING },
                    referencedMemoryTopics: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    'topicTitleArabic',
                    'topicTitleEnglish',
                    'subject',
                    'explanationArabic',
                    'pedagogySteps',
                    'comprehensionCheck',
                    'keyTerms',
                    'clinicalPearl',
                    'evidenceNote',
                    'referencedMemoryTopics',
                  ],
                },
              },
            })
          )
        ),
        fetchVerifiedPubMedSources(question.trim(), level === 'basic' ? 'Physiology' : 'Internal Medicine', 2),
      ]);

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        topicTitleArabic?: string;
        topicTitleEnglish?: string;
        subject?: string;
        explanationArabic?: string;
        pedagogySteps?: Array<{
          stepNumber: number;
          stepKey: string;
          title: string;
          content: string;
          englishTerm?: string;
        }>;
        comprehensionCheck?: {
          questionStem: string;
          options: Array<{ label: string; text: string }>;
          correctLabel: string;
          explanation: string;
        };
        keyTerms?: Array<{ english: string; arabic: string }>;
        clinicalPearl?: string;
        evidenceNote?: string;
        referencedMemoryTopics?: string[];
      };

      const normalizedSubject =
        MEDICAL_DISCIPLINES.find(
          (d) => d.toLowerCase() === String(parsed.subject || '').trim().toLowerCase()
        ) || (level === 'basic' ? 'Physiology' : 'Internal Medicine');

      const disciplineRefs = getCuratedReferencesForDiscipline(normalizedSubject);
      const mergedCitations: SourceCitation[] = [];
      for (const c of [...initialCitations.filter((x) => x.verificationScope === 'live_pubmed_verified'), ...disciplineRefs]) {
        if (!mergedCitations.some((m) => m.id === c.id)) {
          mergedCitations.push(c);
        }
      }

      res.json({
        topicTitleArabic: parsed.topicTitleArabic || question.trim().slice(0, 120),
        topicTitleEnglish: parsed.topicTitleEnglish || parsed.keyTerms?.[0]?.english || 'Medical Concept',
        subject: normalizedSubject,
        explanationArabic: parsed.explanationArabic || '',
        pedagogySteps: Array.isArray(parsed.pedagogySteps) ? parsed.pedagogySteps : [],
        comprehensionCheck: parsed.comprehensionCheck
          ? {
              ...parsed.comprehensionCheck,
              examLanguage: langCtx.examLanguage,
            }
          : undefined,
        keyTerms: parsed.keyTerms || [],
        clinicalPearl: parsed.clinicalPearl || '',
        evidenceNote: parsed.evidenceNote || '',
        sourceCitations: mergedCitations.slice(0, 4),
        masteryLevel: Math.min(3, Math.max(1, Number(masteryStage) || 1)),
        masteryNote:
          'تقدير مستوى الفهم يُحسب تفاعلياً بناءً على إجاباتك التدريبية ولا يضمن الإتقان الكامل أو يغني عن التقييم الأكاديمي.',
        referencedMemoryTopics: Array.isArray(parsed.referencedMemoryTopics)
          ? parsed.referencedMemoryTopics
          : [],
        explanationLanguage: langCtx.explanationLanguage,
        termLanguage: langCtx.termLanguage,
        examLanguage: langCtx.examLanguage,
        quota: guardCtx.quota,
        entitlementTier: guardCtx.entitlement.effectiveTier,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 1b. Adaptive Tutor Feedback & "Teach Me Until I Understand" Loop
  app.post('/api/tutor/adapt', async (req: Request, res: Response) => {
    try {
      const {
        feedbackType = 'confused',
        topic = '',
        discipline = 'Internal Medicine',
        history = [],
        studentAnswer = '',
        questionStem = '',
        correctLabel = '',
        masteryLevel = 1,
        teachUntilUnderstand = true,
      } = req.body as {
        feedbackType?: 'confused' | 'understood' | 'evaluate_answer';
        topic?: string;
        discipline?: string;
        history?: Array<{ role: 'user' | 'assistant'; content: string }>;
        studentAnswer?: string;
        questionStem?: string;
        correctLabel?: string;
        masteryLevel?: number;
        teachUntilUnderstand?: boolean;
      };

      if (!topic || !topic.trim()) {
        res.status(400).json({ error: 'يرجى تحديد الموضوع الطبي للمتابعة التكيفية.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'aiTutor');
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);
      const historyContext = Array.isArray(history)
        ? history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content.slice(0, 500)}`)
            .join('\n')
        : '';

      const prompt = buildAdaptiveFeedbackPrompt({
        feedbackType,
        topic: topic.trim(),
        discipline,
        historyContext,
        studentAnswer,
        questionStem,
        correctLabel,
        masteryLevel: Number(masteryLevel) || 1,
        teachUntilUnderstand: Boolean(teachUntilUnderstand),
        explanationLanguage: langCtx.explanationLanguage,
        termLanguage: langCtx.termLanguage,
        examLanguage: langCtx.examLanguage,
        bilingualTerms: langCtx.bilingualTerms,
        supportedLanguages: langCtx.config.supportedLanguages,
      });

      const [response, sourceCitations] = await Promise.all([
        withTransientRetry(() =>
          ai.models.generateContent({
            model: MODEL_TEXT,
            contents: prompt,
            config: {
              systemInstruction: langCtx.systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  isCorrect: { type: Type.BOOLEAN },
                  misconceptionDiagnosis: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  conceptLinks: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  nextMasteryLevel: { type: Type.INTEGER },
                  masteryStageLabel: { type: Type.STRING },
                  masteryNote: { type: Type.STRING },
                  understoodEstimateReached: { type: Type.BOOLEAN },
                  nextCheckQuestion: {
                    type: Type.OBJECT,
                    properties: {
                      questionStem: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            text: { type: Type.STRING },
                          },
                          required: ['label', 'text'],
                        },
                      },
                      correctLabel: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ['questionStem', 'options', 'correctLabel', 'explanation'],
                  },
                },
                required: [
                  'isCorrect',
                  'misconceptionDiagnosis',
                  'explanation',
                  'conceptLinks',
                  'nextMasteryLevel',
                  'masteryStageLabel',
                  'masteryNote',
                  'understoodEstimateReached',
                  'nextCheckQuestion',
                ],
              },
            },
          })
        ),
        fetchVerifiedPubMedSources(topic.trim(), discipline, 2),
      ]);

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const nextCheck = parsed.nextCheckQuestion as Record<string, unknown> | undefined;
      res.json({
        ...parsed,
        nextCheckQuestion: nextCheck
          ? { ...nextCheck, examLanguage: langCtx.examLanguage }
          : undefined,
        sourceCitations,
        explanationLanguage: langCtx.explanationLanguage,
        examLanguage: langCtx.examLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 2. PDF Lecture Reader (section-by-section)
  app.post('/api/pdf/analyze', async (req: Request, res: Response) => {
    try {
      const { pdfBase64, textContent, fileName = 'Medical Lecture' } = req.body as {
        pdfBase64?: string;
        textContent?: string;
        fileName?: string;
      };

      if (!pdfBase64 && (!textContent || textContent.trim().length < 20)) {
        res.status(400).json({ error: 'يرجى رفع ملف PDF أو إدخال نص المحاضرة الطبية.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'pdfReader');
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];

      if (pdfBase64) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: pdfBase64,
          },
        });
      }

      parts.push({
        text: `Analyze this medical lecture (${fileName}) section by section in ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})${langCtx.bilingualTerms ? ` with ${langCtx.directive.termLang.englishName} medical terminology in parentheses` : ''}.
${textContent ? `Lecture content:\n${textContent.slice(0, 45000)}\n` : ''}
${buildLectureDistinctionInstruction(langCtx.directive.explanationLang.englishName)}

Break the lecture into logical sequential sections (3 to 7 sections depending on length). For EVERY section, provide:
- Section title in ${langCtx.directive.explanationLang.englishName} (sectionTitleArabic) and ${langCtx.directive.termLang.englishName} (sectionTitleEnglish)
- "fromLectureContent": Core facts and explanations taken strictly from this section of the uploaded lecture
- "verifiedExternalAdditions": Helpful verified scientific clarifications or mechanistic links added by MedAI to make the lecture clearer
- "detailedExplanationArabic": Combined clear academic explanation in ${langCtx.directive.explanationLang.englishName}
- Key bilingual glossary terms (${langCtx.directive.termLang.englishName} -> ${langCtx.directive.explanationLang.englishName})
- A concise high-yield clinical pearl in ${langCtx.directive.explanationLang.englishName}.`,
      });

      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                lectureTitleArabic: { type: Type.STRING },
                lectureTitleEnglish: { type: Type.STRING },
                subjectArea: { type: Type.STRING },
                overviewArabic: { type: Type.STRING },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      sectionNumber: { type: Type.INTEGER },
                      sectionTitleArabic: { type: Type.STRING },
                      sectionTitleEnglish: { type: Type.STRING },
                      fromLectureContent: { type: Type.STRING },
                      verifiedExternalAdditions: { type: Type.STRING },
                      detailedExplanationArabic: { type: Type.STRING },
                      keyTerms: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            english: { type: Type.STRING },
                            arabic: { type: Type.STRING },
                          },
                          required: ['english', 'arabic'],
                        },
                      },
                      clinicalPearlArabic: { type: Type.STRING },
                    },
                    required: [
                      'sectionNumber',
                      'sectionTitleArabic',
                      'sectionTitleEnglish',
                      'fromLectureContent',
                      'verifiedExternalAdditions',
                      'detailedExplanationArabic',
                      'keyTerms',
                      'clinicalPearlArabic',
                    ],
                  },
                },
              },
              required: [
                'lectureTitleArabic',
                'lectureTitleEnglish',
                'subjectArea',
                'overviewArabic',
                'sections',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        lectureTitleEnglish?: string;
        subjectArea?: string;
        [key: string]: unknown;
      };
      const sourceCitations = await fetchVerifiedPubMedSources(
        parsed.lectureTitleEnglish || fileName,
        parsed.subjectArea || 'Internal Medicine',
        2
      );
      res.json({
        ...parsed,
        sourceCitations,
        explanationLanguage: langCtx.explanationLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 3. Medical Image Analyzer (Anatomy, Histology, Parasitology, Pathology + Interactive Pins & OSPE)
  app.post('/api/image/analyze', async (req: Request, res: Response) => {
    try {
      const {
        imageBase64,
        mimeType,
        specimenId,
        discipline = 'anatomy',
        question = '',
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        specimenId?: string;
        discipline?: 'anatomy' | 'histology' | 'parasitology' | 'pathology';
        question?: string;
      };

      let resolvedBase64 = imageBase64;
      let resolvedMimeType = mimeType || 'image/jpeg';
      let specimenContext = '';
      let defaultImageCategory: 'real_clinical' | 'real_scientific' | 'educational_diagram' | 'ai_illustration' =
        'real_clinical';

      if (!resolvedBase64 && specimenId && BUILTIN_SPECIMENS[specimenId]) {
        const spec = BUILTIN_SPECIMENS[specimenId];
        const filePath = resolveAssetPath(spec.file);
        if (!filePath) {
          res.status(404).json({ error: 'تعذر العثور على صورة العينة المرجعية.' });
          return;
        }
        resolvedBase64 = fs.readFileSync(filePath).toString('base64');
        resolvedMimeType = spec.mimeType;
        specimenContext = spec.defaultLabel;
        defaultImageCategory = spec.imageCategory;
      }

      if (!resolvedBase64) {
        res.status(400).json({ error: 'يرجى رفع صورة طبية أو اختيار عينة تعليمية.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'imageAnalyzer');
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: resolvedMimeType,
                  data: resolvedBase64,
                },
              },
              {
                text: `Analyze this medical education image for a student studying ${discipline}.
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName}).
Medical Terminology Language: ${langCtx.directive.termLang.englishName}.
${specimenContext ? `Reference context: ${specimenContext}` : ''}
${question ? `Student's specific question: ${question}` : ''}
Instructions:
1. Identify every visible structure/feature systematically (3 to 6 numbered structures).
2. For each structure, estimate approximate normalized marker coordinates (xPercent 10-90, yPercent 10-90) on the image so numbered interactive pins can point near it, plus pinNumber (1, 2, 3...).
3. Explain visual recognition cues (color, stain, shape, position) and significance in detailed ${langCtx.directive.explanationLang.englishName}${langCtx.bilingualTerms ? ` with ${langCtx.directive.termLang.englishName} terminology` : ''}.
4. Classify imageCategory accurately as one of: "real_clinical", "real_scientific", "educational_diagram", "ai_illustration".
5. Generate 2 practical OSPE exam questions (ospeQuestions) based strictly on what is shown in the image, with model answers in ${langCtx.directive.explanationLang.englishName}.
6. Emphasize this is strictly educational and non-diagnostic.`,
              },
            ],
          },
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                specimenTitleArabic: { type: Type.STRING },
                specimenTitleEnglish: { type: Type.STRING },
                discipline: { type: Type.STRING },
                modalityOrStain: { type: Type.STRING },
                imageCategory: {
                  type: Type.STRING,
                  description:
                    'One of: real_clinical, real_scientific, educational_diagram, ai_illustration',
                },
                overviewArabic: { type: Type.STRING },
                structures: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      pinNumber: { type: Type.INTEGER },
                      xPercent: { type: Type.NUMBER },
                      yPercent: { type: Type.NUMBER },
                      nameEnglish: { type: Type.STRING },
                      nameArabic: { type: Type.STRING },
                      visualLocationArabic: { type: Type.STRING },
                      functionOrSignificanceArabic: { type: Type.STRING },
                    },
                    required: [
                      'pinNumber',
                      'xPercent',
                      'yPercent',
                      'nameEnglish',
                      'nameArabic',
                      'visualLocationArabic',
                      'functionOrSignificanceArabic',
                    ],
                  },
                },
                ospeQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      questionArabic: { type: Type.STRING },
                      questionEnglish: { type: Type.STRING },
                      modelAnswerArabic: { type: Type.STRING },
                      keyFindingArabic: { type: Type.STRING },
                    },
                    required: [
                      'questionArabic',
                      'questionEnglish',
                      'modelAnswerArabic',
                      'keyFindingArabic',
                    ],
                  },
                },
                examPearlsArabic: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'specimenTitleArabic',
                'specimenTitleEnglish',
                'discipline',
                'modalityOrStain',
                'imageCategory',
                'overviewArabic',
                'structures',
                'ospeQuestions',
                'examPearlsArabic',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        imageCategory?: string;
        specimenTitleEnglish?: string;
        [key: string]: unknown;
      };
      if (!parsed.imageCategory || specimenId) {
        parsed.imageCategory = specimenId ? defaultImageCategory : (parsed.imageCategory || 'real_clinical');
      }
      const sourceCitations = await fetchVerifiedPubMedSources(
        String(parsed.specimenTitleEnglish || specimenContext || discipline),
        discipline,
        2
      );
      res.json({
        ...parsed,
        sourceCitations,
        explanationLanguage: langCtx.explanationLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 4. MCQ Generator (Supports Topic, Text, or PDF Lecture + Resilient 429/503 Retry)
  app.post('/api/mcq/generate', async (req: Request, res: Response) => {
    try {
      const {
        topic = '',
        sourceText = '',
        pdfBase64,
        fileName = '',
        count = 4,
        difficulty = 'clinical',
      } = req.body as {
        topic?: string;
        sourceText?: string;
        pdfBase64?: string;
        fileName?: string;
        count?: number;
        difficulty?: string;
      };

      if (
        !pdfBase64 &&
        (!topic || topic.trim().length < 2) &&
        (!sourceText || sourceText.trim().length < 20)
      ) {
        res.status(400).json({ error: 'يرجى تحديد الموضوع الطبي أو لصق نص أو رفع ملف PDF للمحاضرة.' });
        return;
      }

      const featureNeeded = pdfBase64 ? 'pdfMcqAndFlashcards' : 'mcqGenerator';
      const guardCtx = enforceAiEntitlementAndQuota(req, res, featureNeeded, pdfBase64 ? 3 : 2);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);
      const maxAllowed = Math.max(2, guardCtx.entitlement.maxMcqCount || 8);
      const safeCount = Math.min(Math.max(Number(count) || 4, 2), maxAllowed);

      const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
      if (pdfBase64) {
        parts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBase64 } });
      }
      parts.push({
        text: `Generate ${safeCount} high-yield medical multiple-choice questions (MCQs).
Topic: ${topic || fileName || 'From provided lecture material'}
Difficulty / Style: ${difficulty}
CRITICAL EXAM LANGUAGE: Write ALL question stems, options, rationales, and takeaways in ${langCtx.directive.examLang.englishName} (${langCtx.directive.examLang.nativeName}, code=${langCtx.examLanguage})${langCtx.bilingualTerms ? ` including accurate ${langCtx.directive.termLang.englishName} medical terminology in parentheses` : ''}.
${sourceText ? `Lecture Source Material:\n${sourceText.slice(0, 30000)}` : ''}

Requirements:
- Each question MUST have exactly 4 options labeled A, B, C, D, with exactly ONE correct option (isCorrect: true) and three false distractors (isCorrect: false).
- CRITICAL: Provide a detailed rationale in ${langCtx.directive.examLang.englishName} for EVERY SINGLE OPTION (explanationArabic) AND a brief misconceptionHint explaining the common student error if a distractor is chosen!
- Ground questions in verified medical sciences (Guyton, Gray's, Robbins, Harper's, Junqueira, CDC DPDx, WHO) without inventing fake citations.`,
      });

      const dedupeKey = hashRequestKey('mcq', {
        topic: topic.trim(),
        difficulty,
        safeCount,
        examLanguage: langCtx.examLanguage,
        termLanguage: langCtx.termLanguage,
        bilingualTerms: langCtx.bilingualTerms,
        hasPdf: Boolean(pdfBase64),
        sourceLen: sourceText.length,
      });

      const [response, sourceCitations] = await Promise.all([
        coalesceInFlight(dedupeKey, () =>
          withTransientRetry(() =>
            ai.models.generateContent({
              model: MODEL_TEXT,
              contents: { parts },
              config: {
                systemInstruction: langCtx.examSystemInstruction,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    questions: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          stemArabic: { type: Type.STRING },
                          englishKeyPhrase: { type: Type.STRING },
                          systemTag: { type: Type.STRING },
                          options: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                textArabic: { type: Type.STRING },
                                englishHighlight: { type: Type.STRING },
                                isCorrect: { type: Type.BOOLEAN },
                                explanationArabic: { type: Type.STRING },
                                misconceptionHint: { type: Type.STRING },
                              },
                              required: [
                                'label',
                                'textArabic',
                                'englishHighlight',
                                'isCorrect',
                                'explanationArabic',
                              ],
                            },
                          },
                          takeawayArabic: { type: Type.STRING },
                        },
                        required: [
                          'id',
                          'stemArabic',
                          'englishKeyPhrase',
                          'systemTag',
                          'options',
                          'takeawayArabic',
                        ],
                      },
                    },
                  },
                  required: ['questions'],
                },
              },
            })
          )
        ),
        fetchVerifiedPubMedSources(topic || fileName || 'medicine', 'Internal Medicine', 2),
      ]);

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      res.json({
        ...parsed,
        sourceCitations,
        explanationLanguage: langCtx.explanationLanguage,
        examLanguage: langCtx.examLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 5. Lecture Summarizer
  app.post('/api/summarize', async (req: Request, res: Response) => {
    try {
      const { textContent, pdfBase64, style = 'structured' } = req.body as {
        textContent?: string;
        pdfBase64?: string;
        style?: string;
      };

      if (!pdfBase64 && (!textContent || textContent.trim().length < 20)) {
        res.status(400).json({ error: 'يرجى إدخال نص المحاضرة أو رفع ملف PDF لتلخيصه.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'summarizer', pdfBase64 ? 3 : 2);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const parts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];

      if (pdfBase64) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: pdfBase64,
          },
        });
      }

      parts.push({
        text: `Create a structured, exam-oriented medical lecture summary in ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})${langCtx.bilingualTerms ? ` with accurate ${langCtx.directive.termLang.englishName} medical terminology` : ''}.
Summary style: ${style}
${textContent ? `Lecture text:\n${textContent.slice(0, 45000)}` : ''}
${buildLectureDistinctionInstruction(langCtx.directive.explanationLang.englishName)}
Organize into learning objectives, structured thematic sections with concise high-density bullet points, key ${langCtx.directive.termLang.englishName}-${langCtx.directive.explanationLang.englishName} comparative concepts, clinical pearls, AND explicit arrays "fromLectureContent" vs "verifiedExternalAdditions".`,
      });

      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                titleArabic: { type: Type.STRING },
                titleEnglish: { type: Type.STRING },
                learningObjectivesArabic: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                sections: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      headingArabic: { type: Type.STRING },
                      headingEnglish: { type: Type.STRING },
                      bulletPointsArabic: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['headingArabic', 'headingEnglish', 'bulletPointsArabic'],
                  },
                },
                fromLectureContent: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                verifiedExternalAdditions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                highYieldComparisons: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      conceptEnglish: { type: Type.STRING },
                      arabicSummary: { type: Type.STRING },
                    },
                    required: ['conceptEnglish', 'arabicSummary'],
                  },
                },
                clinicalPearlsArabic: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: [
                'titleArabic',
                'titleEnglish',
                'learningObjectivesArabic',
                'sections',
                'fromLectureContent',
                'verifiedExternalAdditions',
                'highYieldComparisons',
                'clinicalPearlsArabic',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        titleEnglish?: string;
        [key: string]: unknown;
      };
      const sourceCitations = await fetchVerifiedPubMedSources(
        parsed.titleEnglish || 'medical lecture',
        'Internal Medicine',
        2
      );
      res.json({
        ...parsed,
        sourceCitations,
        explanationLanguage: langCtx.explanationLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 6. Flashcards (Generate from Topic, Notes, or PDF + Persistent SM-2 CRUD)
  app.post('/api/flashcards/generate', async (req: Request, res: Response) => {
    try {
      const { topic = '', sourceText = '', pdfBase64, fileName = '', count = 5 } = req.body as {
        topic?: string;
        sourceText?: string;
        pdfBase64?: string;
        fileName?: string;
        count?: number;
      };

      if (
        !pdfBase64 &&
        (!topic || topic.trim().length < 2) &&
        (!sourceText || sourceText.trim().length < 20)
      ) {
        res.status(400).json({ error: 'يرجى تحديد موضوع طبي أو إدخال نص أو رفع ملف PDF لتوليد البطاقات.' });
        return;
      }

      const featureNeeded = pdfBase64 ? 'pdfMcqAndFlashcards' : 'flashcardsSm2';
      const guardCtx = enforceAiEntitlementAndQuota(req, res, featureNeeded, pdfBase64 ? 2 : 1);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);
      const maxAllowed = Math.max(2, guardCtx.entitlement.maxFlashcardsCount || 10);
      const safeCount = Math.min(Math.max(Number(count) || 5, 2), maxAllowed);

      const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
      if (pdfBase64) {
        parts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBase64 } });
      }
      parts.push({
        text: `Generate ${safeCount} high-yield medical active-recall flashcards.
Topic: ${topic || fileName || 'Provided medical lecture'}
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}
${sourceText ? `Notes:\n${sourceText.slice(0, 25000)}` : ''}
Each card should test one clear medical mechanism, landmark, organism, or drug concept using ${langCtx.directive.explanationLang.englishName} prompts (frontArabic / backArabic / hintArabic) paired with the exact ${langCtx.directive.termLang.englishName} medical term (frontEnglishTerm).`,
      });

      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: { parts },
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                cards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      frontArabic: { type: Type.STRING },
                      frontEnglishTerm: { type: Type.STRING },
                      backArabic: { type: Type.STRING },
                      hintArabic: { type: Type.STRING },
                      category: { type: Type.STRING },
                    },
                    required: [
                      'frontArabic',
                      'frontEnglishTerm',
                      'backArabic',
                      'hintArabic',
                      'category',
                    ],
                  },
                },
              },
              required: ['cards'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const sourceCitations = await fetchVerifiedPubMedSources(
        topic || fileName || 'medicine',
        'Internal Medicine',
        2
      );
      res.json({
        ...parsed,
        sourceCitations,
        explanationLanguage: langCtx.explanationLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  app.get('/api/flashcards', (req: Request, res: Response) => {
    const userId = getUserId(req);
    const all = readFlashcards();
    const userCards = all.filter((c) => c.userId === userId);
    res.json({ cards: userCards });
  });

  app.post('/api/flashcards', (req: Request, res: Response) => {
    const userId = getUserId(req);
    const body = req.body as {
      cards?: Array<{
        frontArabic: string;
        frontEnglishTerm: string;
        backArabic: string;
        hintArabic?: string;
        category?: string;
      }>;
    };

    if (!body.cards || !Array.isArray(body.cards) || body.cards.length === 0) {
      res.status(400).json({ error: 'لا توجد بطاقات صالحة للحفظ.' });
      return;
    }

    const existing = readFlashcards();
    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const created: StoredFlashcard[] = body.cards.map((c) => ({
      id: crypto.randomUUID(),
      userId,
      frontArabic: String(c.frontArabic || '').trim(),
      frontEnglishTerm: String(c.frontEnglishTerm || '').trim(),
      backArabic: String(c.backArabic || '').trim(),
      hintArabic: String(c.hintArabic || '').trim(),
      category: String(c.category || 'طب عام').trim(),
      mastered: false,
      reviewCount: 0,
      easeFactor: 2.5,
      intervalDays: 1,
      repetitions: 0,
      nextReviewAt: nowMs,
      lastReviewedAt: nowMs,
      createdAt: now,
    }));

    writeFlashcards([...created, ...existing]);
    res.status(201).json({ cards: created });
  });

  app.patch('/api/flashcards/:id', (req: Request, res: Response) => {
    const userId = getUserId(req);
    const { id } = req.params;
    const {
      mastered,
      incrementReview,
      easeFactor,
      intervalDays,
      repetitions,
      nextReviewAt,
      lastReviewedAt,
    } = req.body as {
      mastered?: boolean;
      incrementReview?: boolean;
      easeFactor?: number;
      intervalDays?: number;
      repetitions?: number;
      nextReviewAt?: number;
      lastReviewedAt?: number;
    };

    const all = readFlashcards();
    const index = all.findIndex((c) => c.id === id && c.userId === userId);
    if (index === -1) {
      res.status(404).json({ error: 'البطاقة غير موجودة.' });
      return;
    }

    const updated: StoredFlashcard = {
      ...all[index],
      mastered: typeof mastered === 'boolean' ? mastered : all[index].mastered,
      reviewCount: incrementReview ? all[index].reviewCount + 1 : all[index].reviewCount,
      easeFactor: typeof easeFactor === 'number' ? easeFactor : all[index].easeFactor,
      intervalDays: typeof intervalDays === 'number' ? intervalDays : all[index].intervalDays,
      repetitions: typeof repetitions === 'number' ? repetitions : all[index].repetitions,
      nextReviewAt: typeof nextReviewAt === 'number' ? nextReviewAt : all[index].nextReviewAt,
      lastReviewedAt: typeof lastReviewedAt === 'number' ? lastReviewedAt : all[index].lastReviewedAt,
    };
    all[index] = updated;
    writeFlashcards(all);
    res.json({ card: updated });
  });

  app.delete('/api/flashcards/:id', (req: Request, res: Response) => {
    const userId = getUserId(req);
    const { id } = req.params;
    const all = readFlashcards();
    const next = all.filter((c) => !(c.id === id && c.userId === userId));
    if (next.length === all.length) {
      res.status(404).json({ error: 'البطاقة غير موجودة.' });
      return;
    }
    writeFlashcards(next);
    res.json({ deleted: true });
  });

  // 7. Voice Learning (Spoken Question -> Transcribe -> Medical Answer -> Spoken TTS WAV)
  app.post('/api/voice/ask', async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType = 'audio/webm', textQuestion } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        textQuestion?: string;
      };

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'voiceLearning');
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      let transcript = (textQuestion ?? '').trim();

      if (audioBase64) {
        const cleanMime = mimeType.split(';')[0] || 'audio/webm';
        const transcribeRes = await withTransientRetry(() =>
          ai.models.generateContent({
            model: MODEL_TRANSCRIBE,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: audioBase64,
                  },
                },
                {
                  text: 'Transcribe this medical student voice question accurately. Preserve the spoken language and any medical terminology.',
                },
              ],
            },
          })
        );
        transcript = (transcribeRes.text ?? '').trim();
      }

      if (!transcript) {
        res.status(400).json({ error: 'لم يتم التعرف على سؤال صوتي أو نصي. يرجى المحاولة مرة أخرى.' });
        return;
      }

      const answerRes = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Student spoken medical question: "${transcript}"
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}
Provide:
1. A detailed written medical explanation in ${langCtx.directive.explanationLang.englishName} with ${langCtx.directive.termLang.englishName} medical terminology (stored in answerArabic).
2. A natural, clear spoken script in ${langCtx.directive.explanationLang.englishName} (3-5 crisp sentences, including the key medical terms) suitable to be read aloud by a medical tutor (stored in spokenSummaryArabic).
3. Key bilingual medical terms.`,
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answerArabic: { type: Type.STRING },
                spokenSummaryArabic: { type: Type.STRING },
                keyTerms: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      english: { type: Type.STRING },
                      arabic: { type: Type.STRING },
                    },
                    required: ['english', 'arabic'],
                  },
                },
              },
              required: ['answerArabic', 'spokenSummaryArabic', 'keyTerms'],
            },
          },
        })
      );

      const structured = JSON.parse((answerRes.text ?? '{}').trim()) as {
        answerArabic: string;
        spokenSummaryArabic: string;
        keyTerms: Array<{ english: string; arabic: string }>;
      };

      let ttsBase64: string | undefined;
      try {
        const ttsResponse = await withTransientRetry(
          () =>
            ttsAi.models.generateContent({
              model: MODEL_TTS,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: structured.spokenSummaryArabic || structured.answerArabic.slice(0, 600),
                      speechMetadata: {
                        style: 'Clear, calm, articulate medical professor explaining to a student',
                      },
                    },
                  ],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                  },
                },
              },
            }),
          2
        );
        ttsBase64 = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      } catch (ttsErr) {
        console.warn('TTS synthesis fallback (returning text answer):', ttsErr);
      }

      res.json({
        transcript,
        answerArabic: structured.answerArabic,
        spokenSummaryArabic: structured.spokenSummaryArabic,
        keyTerms: structured.keyTerms || [],
        audioBase64: ttsBase64,
        mimeType: ttsBase64 ? 'audio/wav' : undefined,
        explanationLanguage: langCtx.explanationLanguage,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // On-demand TTS for reading any explanation aloud
  app.post('/api/voice/tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      if (!text || text.trim().length < 2) {
        res.status(400).json({ error: 'لا يوجد نص للقراءة الصوتية.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'aiTutor', 1);
      if (!guardCtx) return;

      const ttsResponse = await withTransientRetry(
        () =>
          ttsAi.models.generateContent({
            model: MODEL_TTS,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: text.trim().slice(0, 1200),
                    speechMetadata: {
                      style: 'Clear, calm, articulate medical professor',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          }),
        2
      );

      const audioBase64 = ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        res.status(502).json({ error: 'تعذر توليد الصوت حالياً.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 8. MedAI Smart Memory: Recommend new medical facts related to user's previous interests
  app.post('/api/smart-memory/recommend', async (req: Request, res: Response) => {
    try {
      const {
        studiedTopics = [],
        preferredSubjects = [],
      } = req.body as {
        studiedTopics?: Array<{ topicTitleEnglish: string; subject: string }>;
        preferredSubjects?: string[];
      };

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'smartMemory');
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const topicsSummary = studiedTopics
        .slice(0, 8)
        .map((t) => `${t.topicTitleEnglish} (${t.subject})`)
        .join(', ');
      const subjectsSummary = preferredSubjects.slice(0, 15).join(', ');

      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Generate a personalized new medical educational fact recommendation for a medical student.
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}
Previously studied topics: ${topicsSummary || 'General Anatomy, Physiology, and Pharmacology'}
Preferred subjects: ${subjectsSummary || 'Anatomy, Physiology, Histology, Biochemistry, Parasitology'}

Requirements:
- Recommend ONE high-yield medical fact that builds naturally on the student's prior interests and preferred subjects without simply repeating them verbatim.
- Classify subject strictly from: ${MEDICAL_DISCIPLINES.join(', ')}.
- Write in clear, detailed ${langCtx.directive.explanationLang.englishName} with accurate ${langCtx.directive.termLang.englishName} medical terminology in parentheses.
- Include a concise notification preview (1-2 sentences), a thorough full explanation for when the student opens the notification, and a brief strictly educational Clinical Connection note (never diagnosing or prescribing treatment for the user).`,
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                titleArabic: { type: Type.STRING },
                titleEnglish: { type: Type.STRING },
                subject: { type: Type.STRING },
                factPreviewArabic: { type: Type.STRING },
                fullExplanationArabic: { type: Type.STRING },
                clinicalScenarioArabic: { type: Type.STRING },
              },
              required: [
                'titleArabic',
                'titleEnglish',
                'subject',
                'factPreviewArabic',
                'fullExplanationArabic',
                'clinicalScenarioArabic',
              ],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        titleEnglish?: string;
        subject?: string;
        [key: string]: unknown;
      };
      const sourceCitations = await fetchVerifiedPubMedSources(
        parsed.titleEnglish || subjectsSummary,
        parsed.subject || 'Internal Medicine',
        2
      );
      res.json({
        ...parsed,
        sourceCitations,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 9. Clinical Connection: Educational real-world medical scenarios (strictly non-diagnostic)
  app.post('/api/smart-memory/clinical-connection', async (req: Request, res: Response) => {
    try {
      const {
        topicTitleArabic = '',
        topicTitleEnglish = '',
        subject = 'Internal Medicine',
      } = req.body as {
        topicTitleArabic?: string;
        topicTitleEnglish?: string;
        subject?: string;
      };

      if (!topicTitleEnglish && !topicTitleArabic && !subject) {
        res.status(400).json({ error: 'يرجى تحديد موضوع أو تخصص طبي لبناء السيناريو التعليمي.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'clinicalConnection', 2);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const [response, sourceCitations] = await Promise.all([
        withTransientRetry(() =>
          ai.models.generateContent({
            model: MODEL_TEXT,
            contents: `Create an educational "Clinical Connection" real-world medical scenario connected to the student's studied topic.
Studied Topic: ${topicTitleEnglish || topicTitleArabic || subject}
Subject: ${subject}
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}

Rules:
- Present a realistic educational clinical vignette (fictional patient presentation, key physical findings/labs) to illustrate how the studied mechanism works in real clinical practice.
- Explain step-by-step how the pathophysiology/pharmacology/anatomy/histology/biochemistry/parasitology links to the presentation in detailed ${langCtx.directive.explanationLang.englishName} with ${langCtx.directive.termLang.englishName} medical terminology.
- Explicitly emphasize this is strictly for academic medical education and NEVER for diagnosing the user's own real-life medical condition or giving treatment advice.`,
            config: {
              systemInstruction: langCtx.systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  scenarioTitleArabic: { type: Type.STRING },
                  scenarioTitleEnglish: { type: Type.STRING },
                  subject: { type: Type.STRING },
                  patientVignetteArabic: { type: Type.STRING },
                  keyFindingsArabic: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  mechanismLinkArabic: { type: Type.STRING },
                  clinicalReasoningPearlArabic: { type: Type.STRING },
                  educationalBoundaryNoteArabic: { type: Type.STRING },
                },
                required: [
                  'scenarioTitleArabic',
                  'scenarioTitleEnglish',
                  'subject',
                  'patientVignetteArabic',
                  'keyFindingsArabic',
                  'mechanismLinkArabic',
                  'clinicalReasoningPearlArabic',
                  'educationalBoundaryNoteArabic',
                ],
              },
            },
          })
        ),
        fetchVerifiedPubMedSources(topicTitleEnglish || subject, subject, 2),
      ]);

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      res.json({
        ...parsed,
        sourceCitations,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 10. Medical Illustrative Images across 7 Disciplines (Wikimedia Scientific + Curated Pinned Plates)
  app.get('/api/illustrations/catalog', (_req: Request, res: Response) => {
    res.json({
      disciplines: [
        'Anatomy',
        'Histology',
        'Physiology',
        'Parasitology',
        'Pathology',
        'Embryology',
        'Biochemistry',
      ],
      plates: CURATED_PLATES.map((p) => ({
        id: p.id,
        discipline: p.discipline,
        titleArabic: p.titleArabic,
        titleEnglish: p.titleEnglish,
        imageUrl: p.imageUrl,
        sourceKind: p.sourceKind,
        sourceName: p.sourceName,
        linkedParagraphSnippet: p.titleArabic,
        scientificCaptionArabic: p.scientificCaptionArabic,
        pins: p.pins,
        nonDiagnosticNoteArabic:
          'تنبيه تعليمي: هذه الصورة توضيحية للأغراض الأكاديمية فقط ولا تُعد دليلاً تشخيصياً أو بديلاً عن التقييم الطبي السريري.',
      })),
    });
  });

  app.post('/api/illustrations/resolve', async (req: Request, res: Response) => {
    try {
      const {
        topicTitleArabic,
        topicTitleEnglish,
        subject,
        paragraphText,
        disciplineHint,
      } = req.body as {
        topicTitleArabic?: string;
        topicTitleEnglish?: string;
        subject?: string;
        paragraphText?: string;
        disciplineHint?: string;
      };

      const resolved = await resolveMedicalIllustrations(ai, MODEL_TEXT, {
        topicTitleArabic,
        topicTitleEnglish,
        subject,
        paragraphText,
        disciplineHint,
      });

      res.json(resolved);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 10b. Virtual Patient Simulator (History, Physical Exam, Labs/Imaging & Educational Reasoning Evaluation)
  const VIRTUAL_PATIENT_CASES = new Map<
    string,
    {
      caseId: string;
      discipline: string;
      caseTitleEnglish: string;
      hiddenTruthSummary: string;
      expectedPrimaryDiagnosis: string;
      expectedDifferentials: string[];
      createdAt: number;
    }
  >();

  app.post('/api/virtual-patient/start', async (req: Request, res: Response) => {
    try {
      const {
        discipline = 'Cardiology',
        difficulty = 'clinical',
        caseFocus = '',
      } = req.body as {
        discipline?: string;
        difficulty?: 'basic' | 'clinical';
        caseFocus?: string;
      };

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'virtualPatient', 2);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);

      const [response, sourceCitations] = await Promise.all([
        withTransientRetry(() =>
          ai.models.generateContent({
            model: MODEL_TEXT,
            contents: `Generate an interactive educational Virtual Patient clinical reasoning case for a medical student.
Discipline: ${discipline}
Difficulty: ${difficulty}
Optional Case Focus: ${caseFocus || 'Classic high-yield presentation for medical students'}
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}

Requirements:
- Invent a fictional educational patient (chiefComplaint, demographics, setting, vitalSigns, openingStatement).
- Keep the final diagnosis HIDDEN inside hiddenPrimaryDiagnosis so the student investigates first via history, physical exam, and tests!
- Provide helpful suggestedHistoryQuestions (4-5), availableExamSystems (5), and availableDiagnosticTests (4-5) in ${langCtx.directive.explanationLang.englishName} with ${langCtx.directive.termLang.englishName} terms.
- Strictly academic simulation; include an explicit educational disclaimer.`,
            config: {
              systemInstruction: langCtx.systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  caseTitleArabic: { type: Type.STRING },
                  caseTitleEnglish: { type: Type.STRING },
                  patientAlias: { type: Type.STRING },
                  age: { type: Type.INTEGER },
                  sex: { type: Type.STRING },
                  setting: { type: Type.STRING },
                  chiefComplaint: { type: Type.STRING },
                  openingStatement: { type: Type.STRING },
                  vitalSigns: {
                    type: Type.OBJECT,
                    properties: {
                      bp: { type: Type.STRING },
                      hr: { type: Type.STRING },
                      rr: { type: Type.STRING },
                      temp: { type: Type.STRING },
                      spo2: { type: Type.STRING },
                    },
                    required: ['bp', 'hr', 'rr', 'temp', 'spo2'],
                  },
                  suggestedHistoryQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                  availableExamSystems: { type: Type.ARRAY, items: { type: Type.STRING } },
                  availableDiagnosticTests: { type: Type.ARRAY, items: { type: Type.STRING } },
                  hiddenPrimaryDiagnosis: { type: Type.STRING },
                  hiddenDifferentials: { type: Type.ARRAY, items: { type: Type.STRING } },
                  hiddenPathophysiologySummary: { type: Type.STRING },
                  educationalDisclaimer: { type: Type.STRING },
                },
                required: [
                  'caseTitleArabic',
                  'caseTitleEnglish',
                  'patientAlias',
                  'age',
                  'sex',
                  'setting',
                  'chiefComplaint',
                  'openingStatement',
                  'vitalSigns',
                  'suggestedHistoryQuestions',
                  'availableExamSystems',
                  'availableDiagnosticTests',
                  'hiddenPrimaryDiagnosis',
                  'hiddenDifferentials',
                  'hiddenPathophysiologySummary',
                  'educationalDisclaimer',
                ],
              },
            },
          })
        ),
        fetchVerifiedPubMedSources(caseFocus || discipline, discipline, 2),
      ]);

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        caseTitleArabic?: string;
        caseTitleEnglish?: string;
        patientAlias?: string;
        age?: number;
        sex?: string;
        setting?: string;
        chiefComplaint?: string;
        openingStatement?: string;
        vitalSigns?: Record<string, string>;
        suggestedHistoryQuestions?: string[];
        availableExamSystems?: string[];
        availableDiagnosticTests?: string[];
        hiddenPrimaryDiagnosis?: string;
        hiddenDifferentials?: string[];
        hiddenPathophysiologySummary?: string;
        educationalDisclaimer?: string;
      };

      const caseId = `vp_${crypto.randomUUID().slice(0, 10)}`;
      if (VIRTUAL_PATIENT_CASES.size > 400) {
        const oldestKey = VIRTUAL_PATIENT_CASES.keys().next().value;
        if (oldestKey) VIRTUAL_PATIENT_CASES.delete(oldestKey);
      }
      VIRTUAL_PATIENT_CASES.set(caseId, {
        caseId,
        discipline,
        caseTitleEnglish: parsed.caseTitleEnglish || `${discipline} Case`,
        hiddenTruthSummary: parsed.hiddenPathophysiologySummary || '',
        expectedPrimaryDiagnosis: parsed.hiddenPrimaryDiagnosis || '',
        expectedDifferentials: Array.isArray(parsed.hiddenDifferentials) ? parsed.hiddenDifferentials : [],
        createdAt: Date.now(),
      });

      res.json({
        caseId,
        discipline,
        difficulty,
        caseTitleArabic: parsed.caseTitleArabic || 'حالة مريض افتراضي تعليمية',
        caseTitleEnglish: parsed.caseTitleEnglish || `${discipline} Simulation`,
        patientAlias: parsed.patientAlias || 'مريض افتراضي',
        age: parsed.age || 45,
        sex: parsed.sex || 'Male',
        setting: parsed.setting || 'قسم الطوارئ التعليمي',
        chiefComplaint: parsed.chiefComplaint || '',
        openingStatement: parsed.openingStatement || '',
        vitalSigns: parsed.vitalSigns || {},
        suggestedHistoryQuestions: parsed.suggestedHistoryQuestions || [],
        availableExamSystems: parsed.availableExamSystems || [],
        availableDiagnosticTests: parsed.availableDiagnosticTests || [],
        educationalDisclaimer:
          parsed.educationalDisclaimer ||
          'محاكاة تعليمية أكاديمية لطلاب الطب فقط، وليست حالة حقيقية أو استشارة طبية.',
        sourceCitations,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  app.post('/api/virtual-patient/step', async (req: Request, res: Response) => {
    try {
      const {
        caseId = '',
        discipline = 'Internal Medicine',
        actionType = 'history',
        requestText = '',
        caseSummary = '',
        historyLog = [],
      } = req.body as {
        caseId?: string;
        discipline?: string;
        actionType?: 'history' | 'physical_exam' | 'diagnostic_test';
        requestText?: string;
        caseSummary?: string;
        historyLog?: string[];
      };

      if (!requestText || requestText.trim().length < 2) {
        res.status(400).json({ error: 'يرجى تحديد السؤال أو الفحص أو التحليل المطلوب.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'virtualPatient', 1);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);
      const hidden = VIRTUAL_PATIENT_CASES.get(caseId);

      const response = await withTransientRetry(() =>
        ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `You are simulating a Virtual Patient educational encounter.
Case Discipline: ${hidden?.discipline || discipline}
Case Presentation: ${caseSummary}
Hidden Underlying Case Truth (DO NOT reveal diagnosis prematurely unless obvious from lab pathognomonic test): ${hidden?.expectedPrimaryDiagnosis || 'Consistent with case presentation'} | ${hidden?.hiddenTruthSummary || ''}
Prior Actions: ${Array.isArray(historyLog) ? historyLog.slice(-8).join(' ; ') : ''}

Student Action Type: ${actionType}
Student Request: "${requestText.trim()}"
Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}

Rules:
- If actionType="history": Reply naturally in the simulated patient's voice + provide concise pertinent clinical history cues without directly naming the final diagnosis.
- If actionType="physical_exam": Return realistic objective physical examination findings for the requested organ system.
- If actionType="diagnostic_test": Return realistic numeric labs / ECG / imaging findings consistent with the underlying pathophysiology (do NOT invent references).
- Include a brief educational teachingHint guiding the student's reasoning without giving away the final answer.`,
          config: {
            systemInstruction: langCtx.systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                responseText: { type: Type.STRING },
                clinicalFindingSummary: { type: Type.STRING },
                teachingHint: { type: Type.STRING },
              },
              required: ['responseText', 'clinicalFindingSummary', 'teachingHint'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      res.json({
        ...parsed,
        actionType,
        requestText: requestText.trim(),
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  app.post('/api/virtual-patient/evaluate', async (req: Request, res: Response) => {
    try {
      const {
        caseId = '',
        discipline = 'Internal Medicine',
        caseSummary = '',
        primaryDiagnosis = '',
        differentials = [],
        reasoning = '',
        workupDone = [],
      } = req.body as {
        caseId?: string;
        discipline?: string;
        caseSummary?: string;
        primaryDiagnosis?: string;
        differentials?: string[];
        reasoning?: string;
        workupDone?: string[];
      };

      if (!primaryDiagnosis || primaryDiagnosis.trim().length < 2) {
        res.status(400).json({ error: 'يرجى كتابة التشخيص المبدئي والتفريقي للتقييم.' });
        return;
      }

      const guardCtx = enforceAiEntitlementAndQuota(req, res, 'virtualPatient', 2);
      if (!guardCtx) return;

      const langCtx = getLangConfigFromRequest(req.body as Record<string, unknown>);
      const hidden = VIRTUAL_PATIENT_CASES.get(caseId);

      const [response, sourceCitations] = await Promise.all([
        withTransientRetry(() =>
          ai.models.generateContent({
            model: MODEL_TEXT,
            contents: `Evaluate a medical student's clinical reasoning in the Virtual Patient educational simulator.
Case Discipline: ${hidden?.discipline || discipline}
Case Summary: ${caseSummary}
Authoritative Case Primary Diagnosis: ${hidden?.expectedPrimaryDiagnosis || 'Determine best match from vignette & workup'}
Key Differentials: ${(hidden?.expectedDifferentials || []).join(', ')}
Underlying Pathophysiology Truth: ${hidden?.hiddenTruthSummary || ''}

Student's Workup Performed: ${Array.isArray(workupDone) ? workupDone.join(' | ') : 'None recorded'}
Student's Primary Diagnosis: "${primaryDiagnosis.trim()}"
Student's Differentials: ${Array.isArray(differentials) ? differentials.join(', ') : ''}
Student's Clinical Reasoning: "${reasoning.trim()}"

Output Language: ${langCtx.directive.explanationLang.englishName} (${langCtx.directive.explanationLang.nativeName})
Medical Terminology Language: ${langCtx.directive.termLang.englishName}

Evaluate honestly and constructively:
1. Judge whether the student's primary diagnosis matches (isPrimaryDiagnosisAccurate).
2. Reveal finalDiagnosis clearly with ${langCtx.directive.termLang.englishName} terminology.
3. Diagnose any clinical misconception or anchor bias if inaccurate ("misconceptionDiagnosis") and list key findings/exams the student missed ("missedFindings").
4. Explain step-by-step pathophysiologyLink connecting the patient's symptoms, exam, and test results.
5. Evaluate rubricChecklist booleans honestly based on actual student workupDone & reasoning.`,
            config: {
              systemInstruction: langCtx.systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  isPrimaryDiagnosisAccurate: { type: Type.BOOLEAN },
                  finalDiagnosis: { type: Type.STRING },
                  differentialFeedback: { type: Type.STRING },
                  misconceptionDiagnosis: { type: Type.STRING },
                  missedFindings: { type: Type.ARRAY, items: { type: Type.STRING } },
                  pathophysiologyLink: { type: Type.STRING },
                  clinicalTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
                  rubricChecklist: {
                    type: Type.OBJECT,
                    properties: {
                      historyGathered: { type: Type.BOOLEAN },
                      examTargeted: { type: Type.BOOLEAN },
                      testsJustified: { type: Type.BOOLEAN },
                      reasoningSound: { type: Type.BOOLEAN },
                    },
                    required: ['historyGathered', 'examTargeted', 'testsJustified', 'reasoningSound'],
                  },
                },
                required: [
                  'isPrimaryDiagnosisAccurate',
                  'finalDiagnosis',
                  'differentialFeedback',
                  'misconceptionDiagnosis',
                  'missedFindings',
                  'pathophysiologyLink',
                  'clinicalTakeaways',
                  'rubricChecklist',
                ],
              },
            },
          })
        ),
        fetchVerifiedPubMedSources(hidden?.expectedPrimaryDiagnosis || primaryDiagnosis, discipline, 2),
      ]);

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      res.json({
        ...parsed,
        sourceCitations,
        quota: guardCtx.quota,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message, retryable: formatted.retryable });
    }
  });

  // 11. Central App Config, Feature Flags & Remote Updatable Medical Catalog
  app.get('/api/config', (_req: Request, res: Response) => {
    res.json(readCentralConfig());
  });

  app.put('/api/admin/config', (req: Request, res: Response) => {
    const body = req.body as Partial<ReturnType<typeof readCentralConfig>>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'إعدادات غير صالحة.' });
      return;
    }
    const updated = updateCentralConfig(body);
    res.json(updated);
  });

  app.get('/api/catalog', (_req: Request, res: Response) => {
    res.json(readRemoteCatalog());
  });

  app.post('/api/admin/catalog/questions', (req: Request, res: Response) => {
    const body = req.body as {
      discipline?: string;
      titleArabic?: string;
      titleEnglish?: string;
      stemArabic?: string;
      options?: Array<{
        label: 'A' | 'B' | 'C' | 'D';
        textArabic: string;
        englishHighlight: string;
        isCorrect: boolean;
        explanationArabic: string;
      }>;
      takeawayArabic?: string;
    };
    if (!body?.stemArabic?.trim() || !Array.isArray(body.options) || body.options.length !== 4) {
      res.status(400).json({ error: 'يجب توفير نص السؤال وأربعة خيارات.' });
      return;
    }
    const updated = addRemoteQuestionPack({
      discipline: String(body.discipline || 'Internal Medicine').trim(),
      titleArabic: String(body.titleArabic || 'سؤال تدريبي مضاف').trim(),
      titleEnglish: String(body.titleEnglish || 'Remote Question').trim(),
      stemArabic: body.stemArabic.trim(),
      options: body.options,
      takeawayArabic: String(body.takeawayArabic || '').trim(),
    });
    res.status(201).json(updated);
  });

  app.post('/api/admin/catalog/flashcards', (req: Request, res: Response) => {
    const body = req.body as {
      discipline?: string;
      frontArabic?: string;
      frontEnglishTerm?: string;
      backArabic?: string;
      hintArabic?: string;
    };
    if (!body?.frontArabic?.trim() || !body?.backArabic?.trim()) {
      res.status(400).json({ error: 'يجب إدخال وجه البطاقة الأمامي والخلفي.' });
      return;
    }
    const updated = addRemoteFlashcardPack({
      discipline: String(body.discipline || 'Internal Medicine').trim(),
      frontArabic: body.frontArabic.trim(),
      frontEnglishTerm: String(body.frontEnglishTerm || 'Medical Card').trim(),
      backArabic: body.backArabic.trim(),
      hintArabic: String(body.hintArabic || '').trim(),
    });
    res.status(201).json(updated);
  });

  // 12. Multilingual Config, Server Entitlements, Yemen Policy, Cost Guard, & Google Play Billing
  app.get('/api/entitlements/me', (req: Request, res: Response) => {
    const userId = getUserId(req);
    const usageKey = buildIpAwareUserKey(req, userId);
    const config = readCentralConfig();
    const entitlement = resolveRequestEntitlement(req, userId);
    const quota = getQuotaSnapshot(usageKey, entitlement);
    res.json({
      entitlement,
      quota,
      plans: config.subscriptionPlans,
      supportedLanguages: config.supportedLanguages,
      regionalPolicy: config.regionalPolicy,
      costLimits: config.costLimits,
    });
  });

  app.get('/api/billing/availability', (req: Request, res: Response) => {
    const country = String(req.query.country || 'US').trim().toUpperCase();
    const config = readCentralConfig();
    res.json(checkCountryBillingAvailability(country, config));
  });

  app.get('/api/billing/plans', (req: Request, res: Response) => {
    const config = readCentralConfig();
    const availability = checkCountryBillingAvailability(
      String(req.query.country || 'US'),
      config
    );
    const requestedCurrency = String(req.query.currency || availability.currency || 'USD')
      .trim()
      .toUpperCase();

    const localizedPlans = config.subscriptionPlans.map((plan) => {
      const price =
        plan.currencyOverrides[requestedCurrency] ||
        plan.currencyOverrides.USD || {
          currency: 'USD',
          symbol: '$',
          monthlyAmount: plan.monthlyUsd,
          yearlyAmount: plan.yearlyUsd,
        };
      return {
        ...plan,
        localizedPrice: price,
      };
    });

    res.json({
      currency: requestedCurrency,
      availability,
      plans: localizedPlans,
      regionalPolicy: config.regionalPolicy,
    });
  });

  app.post('/api/billing/google-play/verify', async (req: Request, res: Response) => {
    try {
      const userId = getUserId(req);
      const { productId, purchaseToken, packageName } = req.body as {
        productId?: string;
        purchaseToken?: string;
        packageName?: string;
      };

      if (!productId || !purchaseToken) {
        res.status(400).json({ error: 'productId و purchaseToken مطلوبان للتحقق.' });
        return;
      }

      const outcome = await verifyGooglePlaySubscription({
        userId,
        packageName,
        productId: String(productId).trim(),
        purchaseToken: String(purchaseToken).trim(),
      });

      if (outcome.status === 'NOT_CONFIGURED') {
        res.status(501).json(outcome);
        return;
      }
      if (!outcome.verified) {
        res.status(400).json(outcome);
        return;
      }

      const entitlement = resolveRequestEntitlement(req, userId);
      const quota = getQuotaSnapshot(buildIpAwareUserKey(req, userId), entitlement);
      res.json({
        ...outcome,
        entitlement,
        quota,
      });
    } catch (err) {
      res.status(502).json({
        verified: false,
        error: err instanceof Error ? err.message : 'Google Play verification error',
      });
    }
  });

  app.post('/api/billing/google-play/rtdn', (req: Request, res: Response) => {
    const expectedToken = process.env.GOOGLE_PLAY_RTDN_TOKEN;
    if (expectedToken) {
      const supplied = String(req.header('x-rtdn-token') || req.query.token || '').trim();
      if (supplied !== expectedToken) {
        res.status(403).json({ error: 'Invalid RTDN verification token' });
        return;
      }
    }

    let payload = req.body as {
      notificationType?: number;
      purchaseToken?: string;
      subscriptionId?: string;
      userId?: string;
      message?: { data?: string };
    };

    if (payload?.message?.data) {
      try {
        const decoded = Buffer.from(payload.message.data, 'base64').toString('utf8');
        const parsed = JSON.parse(decoded) as {
          subscriptionNotification?: {
            notificationType?: number;
            purchaseToken?: string;
            subscriptionId?: string;
          };
          obfuscatedExternalAccountId?: string;
        };
        if (parsed.subscriptionNotification) {
          payload = {
            notificationType: parsed.subscriptionNotification.notificationType,
            purchaseToken: parsed.subscriptionNotification.purchaseToken,
            subscriptionId: parsed.subscriptionNotification.subscriptionId,
            userId: parsed.obfuscatedExternalAccountId || payload.userId,
          };
        }
      } catch {
        // ignore malformed Pub/Sub envelope
      }
    }

    const result = processPlayRtdnEvent(payload || {});
    res.json(result);
  });

  app.get('/api/admin/telemetry', (_req: Request, res: Response) => {
    const config = readCentralConfig();
    res.json({
      telemetry: getCostTelemetrySummary(),
      regionalPolicy: config.regionalPolicy,
      costLimits: config.costLimits,
      plansCount: config.subscriptionPlans.length,
      languagesCount: config.supportedLanguages.filter((l) => l.enabled).length,
    });
  });

  // Read-only policy simulator for Admin Dashboard (does not alter stored production user state)
  app.post('/api/admin/entitlements/simulate', (req: Request, res: Response) => {
    const {
      countryCode = 'YE',
      trustedEdgeSignal = true,
      declaredTimezone = '',
      simCountry = '',
      verifiedOriginDaysAgo = null,
      activeTier = null,
    } = req.body as {
      countryCode?: string;
      trustedEdgeSignal?: boolean;
      declaredTimezone?: string;
      simCountry?: string;
      verifiedOriginDaysAgo?: number | null;
      activeTier?: SubscriptionTierId | null;
    };

    const config = readCentralConfig();
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const graceMs = config.regionalPolicy.travelGraceDays * dayMs;

    const existingRecord =
      verifiedOriginDaysAgo !== null && Number.isFinite(Number(verifiedOriginDaysAgo))
        ? {
            userId: 'sim-user',
            verifiedOriginCountry: 'YE',
            lastObservedCountry: 'YE',
            lastVerifiedInFreeRegionAt: now - Number(verifiedOriginDaysAgo) * dayMs,
            travelGraceUntil: now - Number(verifiedOriginDaysAgo) * dayMs + graceMs,
            anomalyScore: 0,
            lastSignalNote: 'Simulated prior Yemen verification',
            activeSubscription:
              activeTier && activeTier !== 'free'
                ? {
                    tier: activeTier,
                    billingCycle: 'monthly' as const,
                    productId: `medai_${activeTier}_monthly`,
                    purchaseTokenHash: 'sim-hash',
                    expiresAt: now + 30 * dayMs,
                    autoRenewing: true,
                    source: 'google_play' as const,
                    updatedAt: now,
                  }
                : undefined,
            updatedAt: now,
          }
        : activeTier && activeTier !== 'free'
          ? {
              userId: 'sim-user',
              verifiedOriginCountry: null,
              lastObservedCountry: String(countryCode).toUpperCase(),
              lastVerifiedInFreeRegionAt: null,
              travelGraceUntil: null,
              anomalyScore: 0,
              lastSignalNote: 'Simulated Play subscription',
              activeSubscription: {
                tier: activeTier,
                billingCycle: 'monthly' as const,
                productId: `medai_${activeTier}_monthly`,
                purchaseTokenHash: 'sim-hash',
                expiresAt: now + 30 * dayMs,
                autoRenewing: true,
                source: 'google_play' as const,
                updatedAt: now,
              },
              updatedAt: now,
            }
          : undefined;

    const { entitlement } = evaluateRegionalEntitlement({
      userId: 'sim-user',
      signals: {
        networkCountry: String(countryCode || 'ZZ').toUpperCase(),
        trustedEdgeSignal: Boolean(trustedEdgeSignal),
        declaredTimezone: declaredTimezone || undefined,
        simCountry: simCountry ? String(simCountry).toUpperCase() : undefined,
      },
      existingRecord,
      config,
      nowMs: now,
    });

    res.json({ entitlement });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MedAI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MedAI server:', err);
  process.exit(1);
});
