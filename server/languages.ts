export type LanguageCode = string; // Core: 'ar' | 'en' | 'fr' | 'de' | 'es' | 'zh' + extensible

export interface LanguageConfigItem {
  code: string;
  nativeName: string;
  englishName: string;
  direction: 'rtl' | 'ltr';
  enabled: boolean;
}

export const DEFAULT_SUPPORTED_LANGUAGES: LanguageConfigItem[] = [
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', direction: 'rtl', enabled: true },
  { code: 'en', nativeName: 'English', englishName: 'English', direction: 'ltr', enabled: true },
  { code: 'fr', nativeName: 'Français', englishName: 'French', direction: 'ltr', enabled: true },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', direction: 'ltr', enabled: true },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', direction: 'ltr', enabled: true },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', direction: 'ltr', enabled: true },
];

export function resolveLanguageSpec(
  code: string | undefined,
  supported: LanguageConfigItem[] = DEFAULT_SUPPORTED_LANGUAGES
): LanguageConfigItem {
  const normalized = String(code || 'ar').trim().toLowerCase();
  const found = supported.find((l) => l.code.toLowerCase() === normalized && l.enabled);
  if (found) return found;
  return (
    supported.find((l) => l.code === 'ar' && l.enabled) ||
    supported.find((l) => l.enabled) ||
    DEFAULT_SUPPORTED_LANGUAGES[0]
  );
}

export interface MultilingualPromptOptions {
  explanationLanguage?: string;
  termLanguage?: string;
  examLanguage?: string;
  bilingualTerms?: boolean;
  supportedLanguages?: LanguageConfigItem[];
}

export function buildMultilingualAiDirective(options: MultilingualPromptOptions): {
  explanationLang: LanguageConfigItem;
  termLang: LanguageConfigItem;
  examLang: LanguageConfigItem;
  bilingualTerms: boolean;
  directiveText: string;
} {
  const supported = options.supportedLanguages || DEFAULT_SUPPORTED_LANGUAGES;
  const explanationLang = resolveLanguageSpec(options.explanationLanguage || 'ar', supported);
  const termLang = resolveLanguageSpec(options.termLanguage || 'en', supported);
  const examLang = resolveLanguageSpec(
    options.examLanguage || options.explanationLanguage || 'ar',
    supported
  );
  const bilingualTerms = options.bilingualTerms !== false;

  const sameLang = explanationLang.code === termLang.code;
  const bilingualLine = bilingualTerms
    ? sameLang
      ? `Always emphasize canonical clinical medical terminology in ${termLang.englishName} (${termLang.nativeName}) inside parentheses where helpful.`
      : `CRITICAL BILINGUAL RULE: Write all main explanations, headings, stems, and rationales in fluent academic ${explanationLang.englishName} (${explanationLang.nativeName}), AND include the exact medical terminology in ${termLang.englishName} (${termLang.nativeName}) in parentheses alongside clinical terms.`
    : `Write explanations strictly in academic ${explanationLang.englishName} (${explanationLang.nativeName}) with standard medical precision.`;

  const directiveText = `Primary Output Language: ${explanationLang.englishName} (${explanationLang.nativeName}, code=${explanationLang.code}).
Medical Terminology Language: ${termLang.englishName} (${termLang.nativeName}, code=${termLang.code}).
Exam / Quiz Language: ${examLang.englishName} (${examLang.nativeName}, code=${examLang.code}).
${bilingualLine}
Important: Keep JSON property keys exactly as specified in the response schema even when values are written in ${explanationLang.englishName}.`;

  return {
    explanationLang,
    termLang,
    examLang,
    bilingualTerms,
    directiveText,
  };
}

export function buildLocalizedSystemInstruction(options: MultilingualPromptOptions): string {
  const { directiveText } = buildMultilingualAiDirective(options);
  return `You are MedAI, an elite academic medical educator for medical, dental, pharmacy, and nursing students worldwide.
${directiveText}
Rules:
1. Maintain strict academic rigor across all medical disciplines (Anatomy, Physiology, Histology, Biochemistry, Parasitology, Pathology, Pharmacology, Microbiology, Embryology, and Clinical Sciences).
2. Preserve conversation continuity cleanly if the student switches explanation or UI language mid-session.
3. Never fabricate or invent fake clinical trial names, journal citations, PMIDs, DOIs, or page numbers. Only state established textbook medical facts.
4. Never diagnose a real patient, never interpret a student's memory history as personal symptoms, and never prescribe or recommend personal treatment; keep all guidance strictly educational.`;
}
