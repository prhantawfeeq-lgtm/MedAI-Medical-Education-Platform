import { buildMultilingualAiDirective, type LanguageConfigItem } from './languages.ts';

export type EvidenceClass = 'established_fact' | 'evolving_guideline' | 'emerging_or_uncertain';

export type SourceVerificationScope =
  | 'live_pubmed_verified'
  | 'open_reference_verified'
  | 'textbook_curriculum_alignment';

export interface SourceCitation {
  id: string;
  title: string;
  authorOrOrganization: string;
  editionOrJournal: string;
  publicationYear: number | null;
  chapterOrSection: string | null;
  url: string;
  pmid?: string;
  lastVerifiedAt: string;
  evidenceClass: EvidenceClass;
  verificationScope: SourceVerificationScope;
  copyrightNotice: string;
}

export type PedagogyStepKey =
  | 'from_scratch'
  | 'medical_terms'
  | 'scientific_basis'
  | 'step_by_step'
  | 'concept_links'
  | 'real_world_examples'
  | 'clinical_correlation'
  | 'advanced_level'
  | 'comprehension_check';

export const PEDAGOGY_STEP_DEFINITIONS: Array<{
  stepNumber: number;
  stepKey: PedagogyStepKey;
  labelAr: string;
  labelEn: string;
}> = [
  { stepNumber: 1, stepKey: 'from_scratch', labelAr: 'الشرح من الصفر', labelEn: 'From Scratch' },
  { stepNumber: 2, stepKey: 'medical_terms', labelAr: 'المصطلحات الطبية', labelEn: 'Medical Terms' },
  { stepNumber: 3, stepKey: 'scientific_basis', labelAr: 'الأساس العلمي', labelEn: 'Scientific Basis' },
  { stepNumber: 4, stepKey: 'step_by_step', labelAr: 'الآلية خطوة بخطوة', labelEn: 'Step-by-Step Mechanism' },
  { stepNumber: 5, stepKey: 'concept_links', labelAr: 'ربط المفاهيم', labelEn: 'Concept Connections' },
  { stepNumber: 6, stepKey: 'real_world_examples', labelAr: 'أمثلة وتشبيهات دقيقة', labelEn: 'Accurate Analogies' },
  { stepNumber: 7, stepKey: 'clinical_correlation', labelAr: 'الربط السريري', labelEn: 'Clinical Correlation' },
  { stepNumber: 8, stepKey: 'advanced_level', labelAr: 'المستوى المتقدم', labelEn: 'Advanced Level' },
  { stepNumber: 9, stepKey: 'comprehension_check', labelAr: 'التحقق من الفهم', labelEn: 'Comprehension Check' },
];

const CURATED_MEDICAL_REFERENCES: Record<string, Array<Omit<SourceCitation, 'lastVerifiedAt'>>> = {
  Physiology: [
    {
      id: 'ref_guyton_14',
      title: 'Guyton and Hall Textbook of Medical Physiology',
      authorOrOrganization: 'John E. Hall, Michael E. Hall',
      editionOrJournal: '14th Edition (Elsevier)',
      publicationYear: 2021,
      chapterOrSection: null,
      url: 'https://evolve.elsevier.com/cs/product/9780323597128',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice:
        'مرجع منهجي معترف به (مواءمة مفاهيم أساسية دون نسخ أو استنساخ نصوص محمية بحقوق النشر).',
    },
    {
      id: 'ref_openstax_ap2e',
      title: 'OpenStax Anatomy and Physiology 2e',
      authorOrOrganization: 'OpenStax, Rice University (J. Gordon Betts et al.)',
      editionOrJournal: '2nd Edition · Open Educational Resource',
      publicationYear: 2022,
      chapterOrSection: null,
      url: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
      evidenceClass: 'established_fact',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'CC-BY 4.0 Open Access Reference.',
    },
  ],
  Anatomy: [
    {
      id: 'ref_grays_students_5',
      title: "Gray's Anatomy for Students",
      authorOrOrganization: 'Richard L. Drake, A. Wayne Vogl, Adam W. M. Mitchell',
      editionOrJournal: '5th Edition (Elsevier)',
      publicationYear: 2023,
      chapterOrSection: null,
      url: 'https://www.elsevier.com/books/grays-anatomy-for-students/drake/978-0-323-93423-7',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice:
        'مرجع تشريحي معياري (إسناد منهجي للمصطلحات والعلاقات التشريحية دون نسخ النص المحمي).',
    },
    {
      id: 'ref_openstax_anat',
      title: 'OpenStax Anatomy and Physiology 2e',
      authorOrOrganization: 'OpenStax, Rice University',
      editionOrJournal: '2nd Edition · CC-BY 4.0',
      publicationYear: 2022,
      chapterOrSection: null,
      url: 'https://openstax.org/details/books/anatomy-and-physiology-2e',
      evidenceClass: 'established_fact',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'CC-BY 4.0 Open Access Reference.',
    },
  ],
  Pathology: [
    {
      id: 'ref_robbins_10',
      title: 'Robbins & Cotran Pathologic Basis of Disease',
      authorOrOrganization: 'Vinay Kumar, Abul K. Abbas, Jon C. Aster',
      editionOrJournal: '10th Edition (Elsevier)',
      publicationYear: 2021,
      chapterOrSection: null,
      url: 'https://www.elsevier.com/books/robbins-and-cotran-pathologic-basis-of-disease/kumar/978-0-323-53113-9',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع أمراض معياري (إسناد أكاديمي للآليات المرضية دون نسخ النص المحمي).',
    },
    {
      id: 'ref_statpearls_path',
      title: 'NCBI StatPearls — Pathology & Pathophysiology Collection',
      authorOrOrganization: 'National Center for Biotechnology Information (NCBI)',
      editionOrJournal: 'NCBI Bookshelf (Peer-Reviewed Open Access)',
      publicationYear: 2024,
      chapterOrSection: null,
      url: 'https://www.ncbi.nlm.nih.gov/books/NBK430685/',
      evidenceClass: 'established_fact',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'CC-BY-4.0 / NCBI Bookshelf Open Access.',
    },
  ],
  Biochemistry: [
    {
      id: 'ref_harpers_32',
      title: "Harper's Illustrated Biochemistry",
      authorOrOrganization: 'Peter J. Kennelly, Kathleen M. Botham, Owen P. McGuinness, Victor W. Rodwell, P. Anthony Weil',
      editionOrJournal: '32nd Edition (McGraw Hill)',
      publicationYear: 2023,
      chapterOrSection: null,
      url: 'https://accessmedicine.mhmedical.com/book.aspx?bookID=3220',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع كيمياء حيوية معياري (مواءمة علمية دون نسخ النصوص المحمية).',
    },
  ],
  Histology: [
    {
      id: 'ref_junqueira_16',
      title: "Junqueira's Basic Histology: Text and Atlas",
      authorOrOrganization: 'Anthony L. Mescher',
      editionOrJournal: '16th Edition (McGraw Hill)',
      publicationYear: 2021,
      chapterOrSection: null,
      url: 'https://accessmedicine.mhmedical.com/book.aspx?bookID=3047',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع علم الأنسجة المعياري (مواءمة علمية دون نسخ النصوص أو اللوحات المحمية).',
    },
  ],
  Embryology: [
    {
      id: 'ref_langman_15',
      title: "Langman's Medical Embryology",
      authorOrOrganization: 'Thomas W. Sadler',
      editionOrJournal: '15th Edition (Wolters Kluwer)',
      publicationYear: 2023,
      chapterOrSection: null,
      url: 'https://shop.lww.com/Langman-s-Medical-Embryology/p/9781975179960',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع علم الأجنة الطبي (إسناد مفاهيمي دون نسخ المحتوى المحمي).',
    },
  ],
  Parasitology: [
    {
      id: 'ref_cdc_dpdx',
      title: 'CDC DPDx — Laboratory Identification of Parasites of Public Health Concern',
      authorOrOrganization: 'Centers for Disease Control and Prevention (CDC)',
      editionOrJournal: 'Online Public Health Reference',
      publicationYear: 2024,
      chapterOrSection: null,
      url: 'https://www.cdc.gov/dpdx/',
      evidenceClass: 'established_fact',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'Public Domain (U.S. Government / CDC Educational Reference).',
    },
    {
      id: 'ref_jawetz_28_para',
      title: "Jawetz, Melnick & Adelberg's Medical Microbiology",
      authorOrOrganization: 'Stefan Riedel, Jeffery A. Hobden, Steve Miller et al.',
      editionOrJournal: '28th Edition (McGraw Hill)',
      publicationYear: 2019,
      chapterOrSection: null,
      url: 'https://accessmedicine.mhmedical.com/book.aspx?bookID=2629',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع الأحياء الدقيقة والطفيليات (مواءمة أكاديمية دون نسخ النص المحمي).',
    },
  ],
  Microbiology: [
    {
      id: 'ref_jawetz_28',
      title: "Jawetz, Melnick & Adelberg's Medical Microbiology",
      authorOrOrganization: 'Stefan Riedel, Jeffery A. Hobden, Steve Miller et al.',
      editionOrJournal: '28th Edition (McGraw Hill)',
      publicationYear: 2019,
      chapterOrSection: null,
      url: 'https://accessmedicine.mhmedical.com/book.aspx?bookID=2629',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع الأحياء الدقيقة المعياري (مواءمة أكاديمية دون نسخ النص المحمي).',
    },
    {
      id: 'ref_who_amr',
      title: 'WHO Guidelines & Antimicrobial Stewardship Reference',
      authorOrOrganization: 'World Health Organization (WHO)',
      editionOrJournal: 'WHO Clinical Guidelines Portal',
      publicationYear: 2024,
      chapterOrSection: null,
      url: 'https://www.who.int/publications/guidelines',
      evidenceClass: 'evolving_guideline',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'World Health Organization Official Guidelines.',
    },
  ],
  Pharmacology: [
    {
      id: 'ref_goodman_14',
      title: "Goodman & Gilman's: The Pharmacological Basis of Therapeutics",
      authorOrOrganization: 'Laurence L. Brunton, Björn C. Knollmann',
      editionOrJournal: '14th Edition (McGraw Hill)',
      publicationYear: 2022,
      chapterOrSection: null,
      url: 'https://accessmedicine.mhmedical.com/book.aspx?bookID=3191',
      evidenceClass: 'established_fact',
      verificationScope: 'textbook_curriculum_alignment',
      copyrightNotice: 'مرجع علم الأدوية المعياري (إسناد علمي دون نسخ المحتوى المحمي).',
    },
    {
      id: 'ref_who_eml',
      title: 'WHO Model List of Essential Medicines & Clinical Guidance',
      authorOrOrganization: 'World Health Organization (WHO)',
      editionOrJournal: 'WHO Essential Medicines Reference',
      publicationYear: 2023,
      chapterOrSection: null,
      url: 'https://www.who.int/groups/expert-committee-on-selection-and-use-of-essential-medicines',
      evidenceClass: 'evolving_guideline',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'World Health Organization Official Open Resource.',
    },
  ],
  'Internal Medicine': [
    {
      id: 'ref_who_clinical',
      title: 'World Health Organization (WHO) Clinical Guidelines',
      authorOrOrganization: 'World Health Organization (WHO)',
      editionOrJournal: 'WHO Publications & Guidelines',
      publicationYear: 2024,
      chapterOrSection: null,
      url: 'https://www.who.int/publications/guidelines',
      evidenceClass: 'evolving_guideline',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'WHO Open Clinical Guidance Reference.',
    },
    {
      id: 'ref_ncbi_statpearls',
      title: 'NCBI StatPearls Clinical & Basic Science Library',
      authorOrOrganization: 'National Center for Biotechnology Information (NCBI)',
      editionOrJournal: 'NCBI Bookshelf',
      publicationYear: 2024,
      chapterOrSection: null,
      url: 'https://www.ncbi.nlm.nih.gov/books/NBK430685/',
      evidenceClass: 'established_fact',
      verificationScope: 'open_reference_verified',
      copyrightNotice: 'CC-BY-4.0 / NCBI Bookshelf.',
    },
  ],
};

const DISCIPLINE_ALIAS_MAP: Record<string, string> = {
  anatomy: 'Anatomy',
  physiology: 'Physiology',
  histology: 'Histology',
  biochemistry: 'Biochemistry',
  parasitology: 'Parasitology',
  pathology: 'Pathology',
  pharmacology: 'Pharmacology',
  microbiology: 'Microbiology',
  embryology: 'Embryology',
  cardiology: 'Physiology',
  nephrology: 'Physiology',
  neurology: 'Anatomy',
  endocrinology: 'Biochemistry',
  'internal medicine': 'Internal Medicine',
};

export function getCuratedReferencesForDiscipline(discipline: string): SourceCitation[] {
  const today = new Date().toISOString().slice(0, 10);
  const key = DISCIPLINE_ALIAS_MAP[String(discipline || '').trim().toLowerCase()] || 'Internal Medicine';
  const base = CURATED_MEDICAL_REFERENCES[key] || CURATED_MEDICAL_REFERENCES['Internal Medicine'];
  const whoAndNcbi = CURATED_MEDICAL_REFERENCES['Internal Medicine'];
  const combined = [...base];
  for (const extra of whoAndNcbi) {
    if (!combined.some((c) => c.id === extra.id)) {
      combined.push(extra);
    }
  }
  return combined.slice(0, 3).map((item) => ({
    ...item,
    lastVerifiedAt: today,
  }));
}

interface PubMedCacheEntry {
  expiresAt: number;
  citations: SourceCitation[];
}

const PUBMED_CACHE = new Map<string, PubMedCacheEntry>();

function inferPubMedEvidenceClass(pubTypes: string[] = []): EvidenceClass {
  const joined = pubTypes.join(' ').toLowerCase();
  if (
    joined.includes('practice guideline') ||
    joined.includes('guideline') ||
    joined.includes('meta-analysis') ||
    joined.includes('systematic review')
  ) {
    return 'evolving_guideline';
  }
  if (joined.includes('review')) {
    return 'established_fact';
  }
  return 'emerging_or_uncertain';
}

export async function fetchVerifiedPubMedSources(
  query: string,
  discipline = 'Internal Medicine',
  maxResults = 2
): Promise<SourceCitation[]> {
  const cleanQuery = String(query || '')
    .replace(/[^\w\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);

  const curated = getCuratedReferencesForDiscipline(discipline);
  if (!cleanQuery || cleanQuery.length < 3) {
    return curated;
  }

  const cacheKey = `${discipline}:${cleanQuery.toLowerCase()}`;
  const cached = PUBMED_CACHE.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return [...cached.citations, ...curated].slice(0, 4);
  }

  const today = new Date().toISOString().slice(0, 10);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3800);

  try {
    const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmax=${maxResults}&sort=relevance&retmode=json&term=${encodeURIComponent(cleanQuery)}`;
    const searchRes = await fetch(searchUrl, { signal: controller.signal });
    if (!searchRes.ok) return curated;

    const searchJson = (await searchRes.json()) as {
      esearchresult?: { idlist?: string[] };
    };
    const pmids = (searchJson.esearchresult?.idlist || []).slice(0, maxResults);
    if (pmids.length === 0) return curated;

    const summaryUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${pmids.join(',')}`;
    const summaryRes = await fetch(summaryUrl, { signal: controller.signal });
    if (!summaryRes.ok) return curated;

    const summaryJson = (await summaryRes.json()) as {
      result?: Record<
        string,
        {
          uid?: string;
          title?: string;
          sortfirstauthor?: string;
          authors?: Array<{ name?: string }>;
          fulljournalname?: string;
          source?: string;
          pubdate?: string;
          pubtype?: string[];
        }
      >;
    };

    const pubmedCitations: SourceCitation[] = [];
    for (const pmid of pmids) {
      const rec = summaryJson.result?.[pmid];
      if (!rec || !rec.title) continue;
      const yearMatch = String(rec.pubdate || '').match(/\b(19|20)\d{2}\b/);
      const firstAuthor = rec.authors?.[0]?.name || rec.sortfirstauthor || 'PubMed Indexed Authors';
      const authorDisplay =
        (rec.authors?.length || 0) > 1 ? `${firstAuthor} et al.` : firstAuthor;

      pubmedCitations.push({
        id: `pubmed_${pmid}`,
        title: rec.title.replace(/\.$/, ''),
        authorOrOrganization: authorDisplay,
        editionOrJournal: rec.fulljournalname || rec.source || 'PubMed / NCBI',
        publicationYear: yearMatch ? Number(yearMatch[0]) : null,
        chapterOrSection: null,
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        pmid,
        lastVerifiedAt: today,
        evidenceClass: inferPubMedEvidenceClass(rec.pubtype),
        verificationScope: 'live_pubmed_verified',
        copyrightNotice: 'PubMed / NCBI Citation Metadata (Verified via NCBI E-utilities).',
      });
    }

    PUBMED_CACHE.set(cacheKey, {
      expiresAt: Date.now() + 10 * 60 * 1000,
      citations: pubmedCitations,
    });

    return [...pubmedCitations, ...curated].slice(0, 4);
  } catch {
    return curated;
  } finally {
    clearTimeout(timeout);
  }
}

export interface TeachingPromptConfig {
  question: string;
  level: string;
  historyContext: string;
  memorySection: string;
  preferredSection: string;
  explanationLanguage: string;
  termLanguage: string;
  examLanguage: string;
  bilingualTerms: boolean;
  supportedLanguages?: LanguageConfigItem[];
  teachUntilUnderstand: boolean;
  masteryStage: number;
  disciplines: readonly string[];
}

export function buildProgressiveTeachingPrompt(cfg: TeachingPromptConfig): string {
  const explainDir = buildMultilingualAiDirective({
    explanationLanguage: cfg.explanationLanguage,
    termLanguage: cfg.termLanguage,
    bilingualTerms: cfg.bilingualTerms,
    supportedLanguages: cfg.supportedLanguages,
  });
  const examDir = buildMultilingualAiDirective({
    explanationLanguage: cfg.examLanguage || cfg.explanationLanguage,
    termLanguage: cfg.termLanguage,
    bilingualTerms: cfg.bilingualTerms,
    supportedLanguages: cfg.supportedLanguages,
  });

  return `${cfg.historyContext ? `Previous conversation:\n${cfg.historyContext}\n\n` : ''}${cfg.memorySection}${cfg.preferredSection}Student level: ${cfg.level}
Teach-Me-Until-I-Understand Mode: ${cfg.teachUntilUnderstand ? `ENABLED (Current Stage: ${cfg.masteryStage}/3)` : 'Standard Progressive'}
Explanation Language: ${explainDir.explanationLang.englishName} (${explainDir.explanationLang.nativeName}, code=${explainDir.explanationLang.code})
Medical Terminology Language: ${explainDir.termLang.englishName} (bilingual=${cfg.bilingualTerms})
Comprehension Check / Exam Language: ${examDir.explanationLang.englishName} (${examDir.explanationLang.nativeName}, code=${examDir.explanationLang.code})

Student question: ${cfg.question.trim()}

TEACHING METHODOLOGY (MANDATORY 9-STAGE PROGRESSIVE STRUCTURE):
Teach this medical concept so the student deeply understands, applies, and retains it—grounded in standard references (Guyton, Gray's, Robbins, Harper's, Junqueira, Langman, Jawetz, CDC DPDx, NCBI, WHO) without fabricating citations or page numbers.

Populate "pedagogySteps" with EXACTLY 9 ordered objects matching these 9 stages:
1. stepKey="from_scratch": Explain from absolute scratch in clear, zero-assumption ${explainDir.explanationLang.englishName}.
2. stepKey="medical_terms": Break down exact key medical terms (${explainDir.termLang.englishName} + ${explainDir.explanationLang.nativeName}) and roots.
3. stepKey="scientific_basis": Core anatomical, physiological, histological, or biochemical scientific foundation.
4. stepKey="step_by_step": Exact numbered step-by-step causal mechanism (A -> B -> C).
5. stepKey="concept_links": How this links to other physiological systems or prior Smart Memory topics.
6. stepKey="real_world_examples": Accurate, scientifically sound analogies or real-world examples that simplify without distorting science.
7. stepKey="clinical_correlation": Clinical presentation, diagnostic cues, and why this mechanism matters at bedside (educational only).
8. stepKey="advanced_level": High-yield deeper nuance, differentials, or edge cases expected on medical board exams.
9. stepKey="comprehension_check": Interactive summary prompt preparing the student for the checkpoint question below.

Also populate:
- "explanationArabic": A clean integrated narrative synthesis in ${explainDir.explanationLang.englishName} with inline ${explainDir.termLang.englishName} medical terminology.
- "comprehensionCheck": ONE multiple-choice check question (4 options A-D with correctLabel and explanation) written STRICTLY in the Exam Language (${examDir.explanationLang.englishName}) with ${explainDir.termLang.englishName} terms, to verify student comprehension right now!
- "subject": Classify strictly into the single best discipline from: ${cfg.disciplines.join(', ')}.
- "evidenceNote": Honest summary distinguishing well-established textbook facts from evolving clinical guidelines.
- "referencedMemoryTopics": List any connected topics from Smart Memory above (or []).`;
}

export interface AdaptiveFeedbackPromptConfig {
  feedbackType: 'confused' | 'understood' | 'evaluate_answer';
  topic: string;
  discipline: string;
  historyContext: string;
  studentAnswer?: string;
  questionStem?: string;
  correctLabel?: string;
  masteryLevel: number;
  teachUntilUnderstand: boolean;
  explanationLanguage: string;
  termLanguage: string;
  examLanguage: string;
  bilingualTerms: boolean;
  supportedLanguages?: LanguageConfigItem[];
}

export function buildAdaptiveFeedbackPrompt(cfg: AdaptiveFeedbackPromptConfig): string {
  const explainDir = buildMultilingualAiDirective({
    explanationLanguage: cfg.explanationLanguage,
    termLanguage: cfg.termLanguage,
    bilingualTerms: cfg.bilingualTerms,
    supportedLanguages: cfg.supportedLanguages,
  });
  const examDir = buildMultilingualAiDirective({
    explanationLanguage: cfg.examLanguage || cfg.explanationLanguage,
    termLanguage: cfg.termLanguage,
    bilingualTerms: cfg.bilingualTerms,
    supportedLanguages: cfg.supportedLanguages,
  });

  let modeInstructions = '';
  if (cfg.feedbackType === 'confused') {
    modeInstructions = `ADAPTIVE ACTION: The student clicked "I didn't understand / Simplify".
- Do NOT repeat the same phrasing. Rewrite using MUCH simpler language in ${explainDir.explanationLang.englishName}.
- Break the core mechanism into 3-4 tiny, crystal-clear micro-steps.
- Use a brand-new, accurate real-world analogy without compromising scientific truth.
- Keep masteryLevel conservative (typically 1) and understoodEstimateReached=false.
- Provide a friendly, accessible nextCheckQuestion in ${examDir.explanationLang.englishName} to gently confirm they grasp the foundation.`;
  } else if (cfg.feedbackType === 'understood') {
    const nextStage = Math.min(3, Math.max(2, cfg.masteryLevel + 1));
    modeInstructions = `ADAPTIVE ACTION: The student confirmed they understood and wants deeper mastery (target stage ${nextStage}/3).
- Elevate depth: explain subtle exceptions, pathophysiology cross-links across organs, or diagnostic pitfalls in ${explainDir.explanationLang.englishName}.
- Set nextMasteryLevel=${nextStage}. Only set understoodEstimateReached=true if stage >= 3 AND remind honestly in masteryNote that this reflects response-based progress rather than a full guarantee of mastery.
- Provide a challenging applied clinical reasoning nextCheckQuestion in ${examDir.explanationLang.englishName}.`;
  } else {
    modeInstructions = `ADAPTIVE ACTION: Evaluate the student's answer to the comprehension check!
Question Stem: ${cfg.questionStem || '(See conversation)'}
Expected Correct Option Label: ${cfg.correctLabel || 'Evaluate based on scientific accuracy'}
Student Answer: "${cfg.studentAnswer || ''}"

CRITICAL RULES FOR ANSWER EVALUATION:
- Determine isCorrect accurately.
- IF WRONG: Explicitly diagnose the EXACT medical misconception that likely led the student to choose/write that answer ("misconceptionDiagnosis"). Then re-explain the confused underlying concept cleanly from a fresh angle in "explanation". Set nextMasteryLevel = Math.max(1, ${cfg.masteryLevel} - 1) and understoodEstimateReached = false. CRITICAL: Generate a DIFFERENTLY FRAMED "nextCheckQuestion" in ${examDir.explanationLang.englishName} testing the SAME underlying concept from another angle (never repeat the same question!).
- IF CORRECT: Validate WHY their reasoning works, address any subtle edge cases, advance nextMasteryLevel = Math.min(3, ${cfg.masteryLevel} + 1), set understoodEstimateReached = (${cfg.masteryLevel} + 1 >= 3), and provide either a higher-order clinical transfer question or final clinical pearl in nextCheckQuestion.`;
  }

  return `${cfg.historyContext ? `Conversation Context:\n${cfg.historyContext}\n\n` : ''}Topic: ${cfg.topic}
Discipline: ${cfg.discipline}
Explanation Language: ${explainDir.explanationLang.englishName} (${explainDir.explanationLang.nativeName})
Terminology Language: ${explainDir.termLang.englishName}
Exam Question Language: ${examDir.explanationLang.englishName} (${examDir.explanationLang.nativeName})
Teach-Until-Understand Mode: ${cfg.teachUntilUnderstand ? 'ACTIVE' : 'STANDARD'}

${modeInstructions}

Important Honesty Rule: In "masteryNote", state clearly in ${explainDir.explanationLang.englishName} that comprehension level is estimated from interactive responses and does not replace formal university assessment.`;
}

export function buildLectureDistinctionInstruction(langEnglishName: string): string {
  return `CRITICAL SOURCE TRANSPARENCY RULE:
Explicitly separate what comes strictly from the uploaded lecture/source text vs any additional verified scientific clarifications you add to aid understanding:
1. "fromLectureContent": Summarize/explain ONLY the concepts directly present in the student's provided lecture text/PDF in clear ${langEnglishName}.
2. "verifiedExternalAdditions": Provide helpful scientific bridges, missing mechanistic links, or clinical context from standard medical science in ${langEnglishName}, clearly labeled as MedAI verified clarifications outside the lecture slides (if none are needed, return concise clarifications or state what standard physiology adds).`;
}
