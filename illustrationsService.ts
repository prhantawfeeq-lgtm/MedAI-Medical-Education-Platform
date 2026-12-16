import { GoogleGenAI, Type } from '@google/genai';

export type IllustrationDiscipline =
  | 'Anatomy'
  | 'Histology'
  | 'Physiology'
  | 'Parasitology'
  | 'Pathology'
  | 'Embryology'
  | 'Biochemistry';

export interface IllustrationPin {
  id: string;
  xPercent: number;
  yPercent: number;
  labelEnglish: string;
  explanationArabic: string;
}

export interface ResolvedMedicalIllustration {
  id: string;
  discipline: IllustrationDiscipline;
  titleArabic: string;
  titleEnglish: string;
  imageUrl: string;
  sourceKind: 'real_scientific' | 'ai_illustration';
  sourceName: string;
  sourceAuthor?: string;
  sourceLicense?: string;
  sourceUrl?: string;
  linkedParagraphSnippet: string;
  scientificCaptionArabic: string;
  pins: IllustrationPin[];
  nonDiagnosticNoteArabic: string;
}

const NON_DIAGNOSTIC_NOTE_AR =
  'تنبيه تعليمي: هذه الصورة توضيحية للأغراض الأكاديمية فقط ولا تُعد دليلاً تشخيصياً أو بديلاً عن التقييم الطبي السريري.';

interface CuratedPlate {
  id: string;
  discipline: IllustrationDiscipline;
  keywords: string[];
  titleArabic: string;
  titleEnglish: string;
  imageUrl: string;
  sourceKind: 'ai_illustration';
  sourceName: string;
  scientificCaptionArabic: string;
  wikimediaQuery: string;
  pins: IllustrationPin[];
}

export const CURATED_PLATES: CuratedPlate[] = [
  {
    id: 'anatomy_cardiac_chambers',
    discipline: 'Anatomy',
    keywords: [
      'heart',
      'cardiac',
      'ventricle',
      'atrium',
      'valve',
      'mitral',
      'aorta',
      'coronary',
      'قلب',
      'صمام',
      'بطين',
      'أذين',
      'أبهر',
      'anatomy',
      'تشريح',
    ],
    titleArabic: 'التشريح الداخلي لحجرات القلب والصمامات',
    titleEnglish: 'Cardiac Chambers, Valves & Great Vessels',
    imageUrl: '/src/assets/images/anatomy_cardiac_chambers_1796591084666.jpg',
    sourceKind: 'ai_illustration',
    sourceName: 'رسم تشريحي تعليمي مولّد بالذكاء الاصطناعي · MedAI',
    scientificCaptionArabic:
      'مقطع إكليلي للقلب يوضح تدفق الدم بين الأذينين والبطينين عبر الصمامات الأذينية البطينية والهلالية والأوعية الكبرى.',
    wikimediaQuery: 'Heart diagram OpenStax',
    pins: [
      {
        id: 'pin_aorta',
        xPercent: 51,
        yPercent: 18,
        labelEnglish: 'Aortic Arch',
        explanationArabic:
          'قوس الأبهر (Aortic Arch): الشريان الرئيسي الذي يضخ الدم المؤكسج من البطين الأيسر إلى الدورة الجهازية.',
      },
      {
        id: 'pin_ra',
        xPercent: 28,
        yPercent: 45,
        labelEnglish: 'Right Atrium',
        explanationArabic:
          'الأذين الأيمن (Right Atrium): يستقبل الدم غير المؤكسج من الوريدين الأجوفين العلوي والسفلي.',
      },
      {
        id: 'pin_lv',
        xPercent: 68,
        yPercent: 66,
        labelEnglish: 'Left Ventricle Myocardium',
        explanationArabic:
          'عضلة البطين الأيسر (Left Ventricle): الحجرة ذات الجدار العضلي الأسمك لضخ الدم بضغط عالٍ إلى سائر الجسم.',
      },
      {
        id: 'pin_mitral',
        xPercent: 60,
        yPercent: 48,
        labelEnglish: 'Mitral (Bicuspid) Valve',
        explanationArabic:
          'الصمام الميترالي (Mitral Valve): يمنع ارتداد الدم من البطين الأيسر إلى الأذين الأيسر أثناء الانقباض (Systole).',
      },
    ],
  },
  {
    id: 'histology_renal_corpuscle',
    discipline: 'Histology',
    keywords: [
      'histology',
      'tissue',
      'cell',
      'glomerulus',
      'bowman',
      'tubule',
      'cortex',
      'h&e',
      'أنسجة',
      'مجهري',
      'كبيبة',
      'شريحة',
      'نسيج',
      'خلايا',
    ],
    titleArabic: 'البنية المجهرية للجسيم الكلوي والأنابيب (H&E)',
    titleEnglish: 'Renal Corpuscle & Cortical Tubules Histology',
    imageUrl: '/src/assets/images/histology_renal_corpuscle_1796591086883.jpg',
    sourceKind: 'ai_illustration',
    sourceName: 'صورة نسيجية تعليمية مولّدة بالذكاء الاصطناعي · MedAI',
    scientificCaptionArabic:
      'شريحة نسيجية لقشرة الكلية تُظهر الكبيبة الكلوية (Glomerulus) ومحفظة بومان (Bowman Capsule) والأنابيب الملتوية القريبة والبعيدة.',
    wikimediaQuery: 'Renal corpuscle glomerulus',
    pins: [
      {
        id: 'pin_glom',
        xPercent: 48,
        yPercent: 48,
        labelEnglish: 'Glomerular Capillary Tuft',
        explanationArabic:
          'الكبيبة الكلوية (Glomerulus): شبكة شعيرات متخصصة في الترشيح الفائق لبلازما الدم.',
      },
      {
        id: 'pin_bowman',
        xPercent: 34,
        yPercent: 37,
        labelEnglish: "Bowman's Space & Parietal Layer",
        explanationArabic:
          'حيز بومان (Bowman Space): الفراغ الذي يتجمع فيه الراشح الكلوي الأولي قبل دخوله إلى الأنبوب القريب.',
      },
      {
        id: 'pin_pct',
        xPercent: 76,
        yPercent: 62,
        labelEnglish: 'Proximal Convoluted Tubule (PCT)',
        explanationArabic:
          'الأنبوب الملتوي القريب: مبطّن بظهارة مكعبة بسيطة ذات حافة فرشاة (Brush Border) وسيتوبلازم حامضي كثيف لإعادة الامتصاص.',
      },
    ],
  },
  {
    id: 'physiology_nephron',
    discipline: 'Physiology',
    keywords: [
      'nephron',
      'diuretic',
      'loop',
      'furosemide',
      'glomerular',
      'gfr',
      'renal',
      'kidney',
      'acid-base',
      'physiology',
      'نفرون',
      'مدرات',
      'فسيولوجي',
      'وظائف',
      'ترشيح',
      'إفراز',
    ],
    titleArabic: 'آلية عمل النفرون وإعادة الامتصاص (Physiology)',
    titleEnglish: 'Nephron Filtration, Reabsorption & Countercurrent Mechanism',
    imageUrl: '/src/assets/images/physiology_nephron_mechanism_1796594040914.jpg',
    sourceKind: 'ai_illustration',
    sourceName: 'مخطط فسيولوجي تعليمي مولّد بالذكاء الاصطناعي · MedAI',
    scientificCaptionArabic:
      'مخطط يوضح مراحل تكوين البول عبر النفرون: الترشيح الكبيبي، إعادة الامتصاص في الأنبوب القريب، آلية التركيز المضاعف في عروة هنلي، والتنظيم الهرموني في القناة الجامعة.',
    wikimediaQuery: 'Nephron diagram OpenStax',
    pins: [
      {
        id: 'pin_filtration',
        xPercent: 28,
        yPercent: 25,
        labelEnglish: 'Glomerular Filtration (GFR)',
        explanationArabic:
          'الترشيح الكبيبي: تتحكم فيه قوى ستارلنغ وضغط الشريين الوارد والصادر.',
      },
      {
        id: 'pin_henle',
        xPercent: 52,
        yPercent: 68,
        labelEnglish: 'Loop of Henle (NKCC2 Site)',
        explanationArabic:
          'عروة هنلي الصاعدة السميكة: موقع عمل مدرات العروة (Loop Diuretics) وتكوين التدرج الأسموزي اللبي.',
      },
      {
        id: 'pin_collecting',
        xPercent: 79,
        yPercent: 56,
        labelEnglish: 'Collecting Duct (ADH & Aldosterone)',
        explanationArabic:
          'القناة الجامعة: تنظم إعادة امتصاص الماء عبر الأكوابورينات (ADH) والصوديوم والبوتاسيوم عبر الألدوستيرون.',
      },
    ],
  },
  {
    id: 'physiology_cardiac_wiggers',
    discipline: 'Physiology',
    keywords: [
      'cardiac cycle',
      'systole',
      'diastole',
      'wiggers',
      's1',
      's2',
      'ecg',
      'stroke volume',
      'isovolumetric',
      'الدورة القلبية',
      'انقباض',
      'انبساط',
      'أصوات القلب',
    ],
    titleArabic: 'مخطط ويغرز للدورة القلبية وتخطيط القلب (Wiggers Diagram)',
    titleEnglish: 'Wiggers Cardiac Cycle Hemodynamics & Heart Sounds',
    imageUrl: '/illustrations/physiology_cardiac_cycle_wiggers.svg',
    sourceKind: 'ai_illustration',
    sourceName: 'مخطط فسيولوجي متجه تعليمي · MedAI',
    scientificCaptionArabic:
      'مخطط يربط بين تغيرات ضغط الأبهر والبطين الأيسر والأذين مع مركبات تخطيط القلب (P-QRS-T) وصوتي القلب الأول (S1) والثاني (S2).',
    wikimediaQuery: 'Wiggers diagram',
    pins: [
      {
        id: 'pin_s1',
        xPercent: 18,
        yPercent: 52,
        labelEnglish: 'Isovolumetric Contraction & S1',
        explanationArabic:
          'بداية الانقباض متساوي الحجم: إغلاق الصمامين الميترالي وثلاثي الشرف يُحدث الصوت القلبي الأول (S1).',
      },
      {
        id: 'pin_ejection',
        xPercent: 40,
        yPercent: 25,
        labelEnglish: 'Ventricular Ejection Peak (~120 mmHg)',
        explanationArabic:
          'مرحلة القذف البطيني: يفتح الصمام الأبهري عندما يتجاوز ضغط البطين الأيسر ضغط الأبهر (~80 mmHg).',
      },
      {
        id: 'pin_s2',
        xPercent: 54,
        yPercent: 31,
        labelEnglish: 'Dicrotic Notch & S2',
        explanationArabic:
          'الثلمة ثنائية التموج وإغلاق الصمامين الأبهري والرئوي مما يُنتج الصوت القلبي الثاني (S2).',
      },
    ],
  },
  {
    id: 'parasitology_malaria',
    discipline: 'Parasitology',
    keywords: [
      'parasite',
      'parasitology',
      'plasmodium',
      'malaria',
      'helminth',
      'protozoa',
      'giardia',
      'schistosoma',
      'smear',
      'trophozoite',
      'طفيليات',
      'طفيلي',
      'ملاريا',
      'دورة حياة',
      'مسحة',
    ],
    titleArabic: 'مسحة دموية لطفيلي الملاريا (Plasmodium falciparum)',
    titleEnglish: 'Plasmodium Ring-Form Trophozoites in Peripheral Blood',
    imageUrl: '/src/assets/images/parasitology_blood_smear_1796591086480.jpg',
    sourceKind: 'ai_illustration',
    sourceName: 'صورة مجهرية تعليمية مولّدة بالذكاء الاصطناعي · MedAI',
    scientificCaptionArabic:
      'مسحة دموية محيطية بصبغة غيمزا تُظهر الطور الحلقي (Ring-Form Trophozoite) داخل كريات الدم الحمراء مع احتمالية تعدد الإصابة داخل الخلية الواحدة.',
    wikimediaQuery: 'Plasmodium falciparum',
    pins: [
      {
        id: 'pin_ring',
        xPercent: 48,
        yPercent: 46,
        labelEnglish: 'Ring-Form Trophozoite',
        explanationArabic:
          'الطور الحلقي (Ring Form): سيتوبلازم حلقي أزرق دقيق مع نقطة كروماتين حمراء واضحة داخل الكرية الحمراء.',
      },
      {
        id: 'pin_rbc',
        xPercent: 65,
        yPercent: 58,
        labelEnglish: 'Infected Erythrocyte (Normal Size)',
        explanationArabic:
          'كرية دم حمراء مصابة تحتفظ بحجمها الطبيعي غالباً في Plasmodium falciparum مع غياب نقط شوفنر.',
      },
    ],
  },
  {
    id: 'pathology_atherosclerosis_mi',
    discipline: 'Pathology',
    keywords: [
      'pathology',
      'necrosis',
      'infarction',
      'ischemia',
      'thrombus',
      'atherosclerosis',
      'inflammation',
      'carcinoma',
      'أمراض',
      'نخر',
      'احتشاء',
      'تصلب',
      'خثرة',
      'التهاب',
      'مرضي',
    ],
    titleArabic: 'التغيرات المرضية لتمزق اللويحة العصيدية والاحتشاء الإقفاري',
    titleEnglish: 'Atherosclerotic Plaque Rupture & Ischemic Myocardial Necrosis',
    imageUrl: '/src/assets/images/pathology_tissue_injury_1796594042910.jpg',
    sourceKind: 'ai_illustration',
    sourceName: 'رسم مرضي تعليمي مولّد بالذكاء الاصطناعي · MedAI',
    scientificCaptionArabic:
      'مقارنة تعليمية بين الوعاء الدموي والعضلة القلبية السليمة مقابل تمزق اللويحة العصيدية وتكوّن الخثرة السادة المؤدية إلى النخر التخثري (Coagulative Necrosis).',
    wikimediaQuery: 'Myocardial infarction pathology',
    pins: [
      {
        id: 'pin_healthy',
        xPercent: 25,
        yPercent: 42,
        labelEnglish: 'Intact Endothelium & Normal Myocardium',
        explanationArabic:
          'بطانة وعائية سليمة وعضلة قلبية ذات تروية طبيعية وأنوية واضحة.',
      },
      {
        id: 'pin_thrombus',
        xPercent: 72,
        yPercent: 32,
        labelEnglish: 'Plaque Rupture & Occlusive Thrombus',
        explanationArabic:
          'تمزق الغطاء الليفي للويحة العصيدية وتكوّن خثرة دموية تسد لمعة الشريان التاجي.',
      },
      {
        id: 'pin_necrosis',
        xPercent: 76,
        yPercent: 72,
        labelEnglish: 'Ischemic Coagulative Necrosis Zone',
        explanationArabic:
          'منطقة النخر الإقفاري: فقدان التروية يؤدي إلى موت الخلايا العضلية القلبية وارتشاح الخلايا الالتهابية.',
      },
    ],
  },
  {
    id: 'embryology_neurulation',
    discipline: 'Embryology',
    keywords: [
      'embryo',
      'embryology',
      'neural',
      'neurulation',
      'notochord',
      'somite',
      'ectoderm',
      'mesoderm',
      'endoderm',
      'fetal',
      'تطور جنيني',
      'أجنة',
      'جنين',
      'الأنبوب العصبي',
      'أديم',
    ],
    titleArabic: 'مراحل تطور الأنبوب العصبي والعرف العصبي (Neurulation)',
    titleEnglish: 'Embryonic Neurulation Stages & Neural Crest Migration',
    imageUrl: '/src/assets/images/embryology_neural_tube_1796594042076.jpg',
    sourceKind: 'ai_illustration',
    sourceName: 'مخطط أجنة تعليمي مولّد بالذكاء الاصطناعي · MedAI',
    scientificCaptionArabic:
      'رسم تسلسلي يوضح تكوّن الصفيحة العصبية ثم الأخدود العصبي وهجرة خلايا العرف العصبي (Neural Crest) وانغلاق الأنبوب العصبي فوق الحبل الظهري (Notochord).',
    wikimediaQuery: 'Neural tube neurulation',
    pins: [
      {
        id: 'pin_plate',
        xPercent: 50,
        yPercent: 14,
        labelEnglish: 'Neural Plate (Neuroectoderm)',
        explanationArabic:
          'الصفيحة العصبية: تثخن في الأديم الظاهر تحفزه إشارات الحبل الظهري في الأسبوع الجنيني الثالث.',
      },
      {
        id: 'pin_crest',
        xPercent: 60,
        yPercent: 54,
        labelEnglish: 'Neural Crest Cell Migration',
        explanationArabic:
          'خلايا العرف العصبي: تهاجر لتكوين العقد الشوكية، نخاع الكظر، الخلايا الصباغية، وهياكل القوس البلعومي.',
      },
      {
        id: 'pin_tube',
        xPercent: 50,
        yPercent: 86,
        labelEnglish: 'Closed Neural Tube & Notochord',
        explanationArabic:
          'الأنبوب العصبي المغلق: يشكّل لاحقاً الجهاز العصبي المركزي، ويؤدي فشل انغلاقه لعيوب مثل السنسنة المشقوقة (Spina Bifida).',
      },
    ],
  },
  {
    id: 'biochemistry_glycolysis_tca',
    discipline: 'Biochemistry',
    keywords: [
      'biochemistry',
      'glycolysis',
      'tca',
      'krebs',
      'dka',
      'ketoacidosis',
      'insulin',
      'atp',
      'enzyme',
      'metabolic',
      'pfk',
      'pyruvate',
      'glucose',
      'كيمياء حيوية',
      'أيض',
      'تحلل السكر',
      'كريبس',
      'حماض كيتوني',
      'إنزيم',
    ],
    titleArabic: 'المسارات الأيضية: تحلل السكر ودورة كريبس (Glycolysis & TCA)',
    titleEnglish: 'Glycolysis, Pyruvate Dehydrogenase & TCA Cycle Pathway',
    imageUrl: '/illustrations/biochemistry_glycolysis_tca.svg',
    sourceKind: 'ai_illustration',
    sourceName: 'مخطط كيمياء حيوية متجه تعليمي · MedAI',
    scientificCaptionArabic:
      'مخطط يربط مسار تحلل الغلوكوز في السيتوسول (بخطوته المحددة للسرعة PFK-1) مع تحويل البيروفات إلى أسيتيل مرافق الإنزيم أ ودورة كريبس وسلسلة نقل الإلكترون.',
    wikimediaQuery: 'Glycolysis',
    pins: [
      {
        id: 'pin_pfk1',
        xPercent: 26,
        yPercent: 43,
        labelEnglish: 'PFK-1 (Rate-Limiting Enzyme)',
        explanationArabic:
          'إنزيم Phosphofructokinase-1: الخطوة المنظمة الأهم في تحلل السكر، يُنشّط بـ AMP و Fructose-2,6-BP ويُثبّط بـ ATP والسترات.',
      },
      {
        id: 'pin_pdh',
        xPercent: 47,
        yPercent: 76,
        labelEnglish: 'Pyruvate Dehydrogenase (PDH)',
        explanationArabic:
          'معقد نازعة هيدروجين البيروفات: يحوّل البيروفات إلى Acetyl-CoA بدعم العوامل المرافقة (B1, B2, B3, B5, Lipoic acid).',
      },
      {
        id: 'pin_tca',
        xPercent: 72,
        yPercent: 47,
        labelEnglish: 'Citric Acid (TCA) Cycle',
        explanationArabic:
          'دورة كريبس في الميتوكوندريا: تُنتج 3 NADH و1 FADH2 و1 GTP لكل جزيء Acetyl-CoA لدعم الفسفرة التأكسدية.',
      },
    ],
  },
];

export function detectDiscipline(text: string, hint?: string): IllustrationDiscipline {
  const validDisciplines: IllustrationDiscipline[] = [
    'Anatomy',
    'Histology',
    'Physiology',
    'Parasitology',
    'Pathology',
    'Embryology',
    'Biochemistry',
  ];
  if (hint) {
    const matched = validDisciplines.find((d) => d.toLowerCase() === hint.trim().toLowerCase());
    if (matched) return matched;
  }

  const lower = text.toLowerCase();
  let bestDiscipline: IllustrationDiscipline = 'Anatomy';
  let bestScore = -1;
  for (const plate of CURATED_PLATES) {
    let score = 0;
    for (const kw of plate.keywords) {
      if (lower.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestDiscipline = plate.discipline;
    }
  }
  return bestScore > 0 ? bestDiscipline : 'Physiology';
}

export function pickBestCuratedPlate(text: string, discipline: IllustrationDiscipline): CuratedPlate {
  const lower = text.toLowerCase();
  const sameDiscipline = CURATED_PLATES.filter((p) => p.discipline === discipline);
  const pool = sameDiscipline.length > 0 ? sameDiscipline : CURATED_PLATES;

  let best = pool[0];
  let bestScore = -1;
  for (const plate of pool) {
    let score = 0;
    for (const kw of plate.keywords) {
      if (lower.includes(kw)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      best = plate;
    }
  }
  return best;
}

interface WikimediaImageCandidate {
  imageUrl: string;
  sourceAuthor: string;
  sourceLicense: string;
  sourceUrl: string;
  titleEnglish: string;
}

export async function searchWikimediaScientificImage(
  query: string
): Promise<WikimediaImageCandidate | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.searchParams.set('action', 'query');
    url.searchParams.set('format', 'json');
    url.searchParams.set('origin', '*');
    url.searchParams.set('generator', 'search');
    url.searchParams.set('gsrnamespace', '6');
    url.searchParams.set('gsrsearch', query);
    url.searchParams.set('gsrlimit', '5');
    url.searchParams.set('prop', 'imageinfo');
    url.searchParams.set('iiprop', 'url|extmetadata|mime');
    url.searchParams.set('iiurlwidth', '1200');

    const resp = await fetch(url.toString(), {
      signal: controller.signal,
      headers: {
        'User-Agent': 'MedAI-MedicalEducation/1.0 (https://medai.local)',
      },
    });
    if (!resp.ok) return null;

    const data = (await resp.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string;
            imageinfo?: Array<{
              url?: string;
              thumburl?: string;
              descriptionurl?: string;
              mime?: string;
              extmetadata?: {
                Artist?: { value?: string };
                LicenseShortName?: { value?: string };
              };
            }>;
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages || {});
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info) continue;
      const mime = (info.mime || '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/svg+xml'].includes(mime)) continue;
      const chosenUrl = info.thumburl || info.url;
      if (!chosenUrl || !chosenUrl.startsWith('https://upload.wikimedia.org/')) continue;

      const stripHtml = (raw?: string) =>
        (raw || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

      const author = stripHtml(info.extmetadata?.Artist?.value) || 'Wikimedia Commons Contributor';
      const license = stripHtml(info.extmetadata?.LicenseShortName?.value) || 'Open Educational License';
      const titleEnglish = (page.title || query).replace(/^File:/i, '').replace(/\.[^.]+$/, '');

      return {
        imageUrl: chosenUrl,
        sourceAuthor: author.slice(0, 120),
        sourceLicense: license.slice(0, 80),
        sourceUrl: info.descriptionurl || 'https://commons.wikimedia.org',
        titleEnglish: titleEnglish.slice(0, 140),
      };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function resolveMedicalIllustrations(
  ai: GoogleGenAI,
  modelName: string,
  params: {
    topicTitleArabic?: string;
    topicTitleEnglish?: string;
    subject?: string;
    paragraphText?: string;
    disciplineHint?: string;
  }
): Promise<{ discipline: IllustrationDiscipline; illustrations: ResolvedMedicalIllustration[] }> {
  const combinedText = [
    params.topicTitleArabic || '',
    params.topicTitleEnglish || '',
    params.subject || '',
    params.paragraphText || '',
  ].join(' ');

  const discipline = detectDiscipline(combinedText, params.disciplineHint || params.subject);
  const curated = pickBestCuratedPlate(combinedText, discipline);

  const paragraphSnippet =
    (params.paragraphText || params.topicTitleArabic || curated.titleArabic)
      .split(/[.،\n]/)
      .map((s) => s.trim())
      .find((s) => s.length >= 15) || curated.titleArabic;

  const candidateQueries: string[] = [];
  if (params.topicTitleEnglish && params.topicTitleEnglish.trim().length >= 3) {
    const cleanTopic = params.topicTitleEnglish
      .replace(/[()[\],:;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const words = cleanTopic.split(' ').filter(Boolean);
    if (words.length >= 2) {
      candidateQueries.push(words.slice(0, 3).join(' '));
      if (words.length > 2) {
        candidateQueries.push(words.slice(0, 2).join(' '));
      }
    } else if (cleanTopic) {
      candidateQueries.push(cleanTopic);
    }
  }
  if (!candidateQueries.includes(curated.wikimediaQuery)) {
    candidateQueries.push(curated.wikimediaQuery);
  }

  let wikiCandidate: WikimediaImageCandidate | null = null;
  for (const query of candidateQueries) {
    wikiCandidate = await searchWikimediaScientificImage(query);
    if (wikiCandidate) break;
  }

  // Use Gemini to enrich caption + paragraph linkage cleanly (fall back to curated if offline/quota)
  let enrichedCaption = curated.scientificCaptionArabic;
  let enrichedSnippet = paragraphSnippet.slice(0, 220);

  if (process.env.GEMINI_API_KEY) {
    try {
      const prompt = `Link this medical educational illustration (${curated.titleEnglish} · ${discipline}) to the student's paragraph:
Paragraph: "${(params.paragraphText || params.topicTitleArabic || curated.titleArabic).slice(0, 900)}"
Write:
1. linkedParagraphSnippet: exact concise sentence/concept from the paragraph (Arabic with English term) that this visual clarifies.
2. scientificCaptionArabic: clear 2-sentence academic Arabic caption describing what the image shows and how it reinforces the paragraph.`;

      const res = await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              linkedParagraphSnippet: { type: Type.STRING },
              scientificCaptionArabic: { type: Type.STRING },
            },
            required: ['linkedParagraphSnippet', 'scientificCaptionArabic'],
          },
        },
      });
      const parsed = JSON.parse((res.text ?? '{}').trim()) as {
        linkedParagraphSnippet?: string;
        scientificCaptionArabic?: string;
      };
      if (parsed.linkedParagraphSnippet) enrichedSnippet = parsed.linkedParagraphSnippet;
      if (parsed.scientificCaptionArabic) enrichedCaption = parsed.scientificCaptionArabic;
    } catch {
      // Keep curated Arabic caption & snippet safely
    }
  }

  const illustrations: ResolvedMedicalIllustration[] = [
    {
      id: curated.id,
      discipline: curated.discipline,
      titleArabic: curated.titleArabic,
      titleEnglish: curated.titleEnglish,
      imageUrl: curated.imageUrl,
      sourceKind: 'ai_illustration',
      sourceName: curated.sourceName,
      linkedParagraphSnippet: enrichedSnippet,
      scientificCaptionArabic: enrichedCaption,
      pins: curated.pins,
      nonDiagnosticNoteArabic: NON_DIAGNOSTIC_NOTE_AR,
    },
  ];

  if (wikiCandidate) {
    illustrations.unshift({
      id: `wiki_${Date.now()}`,
      discipline,
      titleArabic: `مرجع علمي موثق: ${params.topicTitleArabic || curated.titleArabic}`,
      titleEnglish: wikiCandidate.titleEnglish,
      imageUrl: wikiCandidate.imageUrl,
      sourceKind: 'real_scientific',
      sourceName: 'Wikimedia Commons · Open Scientific Archive',
      sourceAuthor: wikiCandidate.sourceAuthor,
      sourceLicense: wikiCandidate.sourceLicense,
      sourceUrl: wikiCandidate.sourceUrl,
      linkedParagraphSnippet: enrichedSnippet,
      scientificCaptionArabic: `صورة علمية/تشريحية موثقة المصدر لـ (${wikiCandidate.titleEnglish}) تساعد في ربط الشرح النظري بالمرجع العلمي البصري.`,
      pins: [],
      nonDiagnosticNoteArabic: NON_DIAGNOSTIC_NOTE_AR,
    });
  }

  return { discipline, illustrations };
}
