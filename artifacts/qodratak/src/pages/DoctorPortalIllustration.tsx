import type { DoctorPortalLanguage } from "./doctorPortalEnglish";

type DiagramKey =
  | "evidence"
  | "body"
  | "water"
  | "cell"
  | "tissue"
  | "homeostasis"
  | "systems"
  | "dna"
  | "energy"
  | "heart"
  | "lungs"
  | "digestive"
  | "bone"
  | "biochemistry"
  | "renal"
  | "neuron"
  | "microbe"
  | "immunity"
  | "pathology"
  | "pharmacology"
  | "assessment"
  | "diagnostics"
  | "specialties"
  | "internal"
  | "pediatrics"
  | "mental"
  | "emergency"
  | "epidemiology"
  | "research"
  | "membrane";

const diagramByLesson: Record<string, DiagramKey> = {
  "learning-medicine": "evidence",
  "body-directions": "body",
  "matter-and-water": "water",
  "cell-basics": "cell",
  "tissue-types": "tissue",
  homeostasis: "homeostasis",
  "organ-systems": "systems",
  "dna-to-protein": "dna",
  "cellular-energy": "energy",
  "circulation-basics": "heart",
  "respiration-basics": "lungs",
  "digestion-basics": "digestive",
  "gross-anatomy-foundations": "bone",
  "histology-embryology": "tissue",
  "biochemistry-metabolism": "biochemistry",
  "cardiovascular-physiology": "heart",
  "renal-endocrine-physiology": "renal",
  "neuroscience-foundations": "neuron",
  "microbiology-immunology": "microbe",
  "pathology-principles": "pathology",
  "pharmacology-foundations": "pharmacology",
  "clinical-assessment-foundations": "assessment",
  "diagnostics-imaging-literacy": "diagnostics",
  "medicine-surgery-framework": "specialties",
  "internal-medicine-systems": "internal",
  "pediatrics-obstetrics": "pediatrics",
  "mental-health-community-care": "mental",
  "emergency-integrated-care": "emergency",
  "public-health-epidemiology": "epidemiology",
  "clinical-research-ethics": "research",
  "cell-membrane-lesson-02": "membrane",
};

export const doctorPortalIllustrationLessonIds = Object.keys(diagramByLesson);

const text: Record<DiagramKey, { ar: string; en: string; labels: { ar: string[]; en: string[] } }> = {
  evidence: { ar: "سؤال · دليل · مراجعة", en: "Question · Evidence · Review", labels: { ar: ["سؤال", "مصدر موثوق", "تحقق"], en: ["Question", "Reliable source", "Review"] } },
  body: { ar: "المستويات والاتجاهات", en: "Planes and directions", labels: { ar: ["أمامي", "جانبي", "مستوى"], en: ["Anterior", "Lateral", "Plane"] } },
  water: { ar: "جزيء الماء", en: "Water molecule", labels: { ar: ["أكسجين", "هيدروجين", "رابطة"], en: ["Oxygen", "Hydrogen", "Bond"] } },
  cell: { ar: "مكونات الخلية", en: "Cell structures", labels: { ar: ["غشاء", "نواة", "عضيات"], en: ["Membrane", "Nucleus", "Organelles"] } },
  tissue: { ar: "تنظيم الأنسجة", en: "Tissue organization", labels: { ar: ["طلائي", "ضام", "عضلي وعصبي"], en: ["Epithelial", "Connective", "Muscle and nerve"] } },
  homeostasis: { ar: "حلقة الاتزان الداخلي", en: "Homeostatic feedback", labels: { ar: ["تغير", "استجابة", "اتزان"], en: ["Change", "Response", "Balance"] } },
  systems: { ar: "تكامل أجهزة الجسم", en: "Integrated body systems", labels: { ar: ["أجهزة", "إشارات", "تكامل"], en: ["Systems", "Signals", "Integration"] } },
  dna: { ar: "المعلومة الوراثية", en: "Genetic information", labels: { ar: ["DNA", "RNA", "بروتين"], en: ["DNA", "RNA", "Protein"] } },
  energy: { ar: "الطاقة داخل الخلية", en: "Cellular energy", labels: { ar: ["مادة أولية", "مسار", "ATP"], en: ["Substrate", "Pathway", "ATP"] } },
  heart: { ar: "مسار الدورة الدموية", en: "Circulatory pathway", labels: { ar: ["القلب", "الرئتان", "الأنسجة"], en: ["Heart", "Lungs", "Tissues"] } },
  lungs: { ar: "التهوية وتبادل الغازات", en: "Ventilation and gas exchange", labels: { ar: ["هواء", "رئتان", "شعيرات"], en: ["Air", "Lungs", "Capillaries"] } },
  digestive: { ar: "مسار الهضم والامتصاص", en: "Digestion and absorption", labels: { ar: ["هضم", "أمعاء", "امتصاص"], en: ["Digestion", "Intestine", "Absorption"] } },
  bone: { ar: "العظم والمفصل والعضلة", en: "Bone, joint, and muscle", labels: { ar: ["عظم", "مفصل", "وتر"], en: ["Bone", "Joint", "Tendon"] } },
  biochemistry: { ar: "مسارات الجزيئات والطاقة", en: "Molecules and energy pathways", labels: { ar: ["جزيئات", "إنزيم", "طاقة"], en: ["Molecules", "Enzyme", "Energy"] } },
  renal: { ar: "الوحدة الكلوية", en: "The nephron", labels: { ar: ["ترشيح", "أنبوب", "إعادة امتصاص"], en: ["Filtration", "Tubule", "Reabsorption"] } },
  neuron: { ar: "العصبون والاتصال", en: "Neuron and signaling", labels: { ar: ["استقبال", "محور", "مشبك"], en: ["Input", "Axon", "Synapse"] } },
  microbe: { ar: "مجموعات الأحياء الدقيقة", en: "Microorganism groups", labels: { ar: ["بكتيريا", "فيروس", "فطر"], en: ["Bacterium", "Virus", "Fungus"] } },
  immunity: { ar: "استجابة المناعة", en: "Immune response", labels: { ar: ["حاجز", "استجابة فطرية", "ذاكرة"], en: ["Barrier", "Innate response", "Memory"] } },
  pathology: { ar: "من الأذى إلى الإصلاح", en: "From injury to repair", labels: { ar: ["تكيف", "التهاب", "إصلاح"], en: ["Adaptation", "Inflammation", "Repair"] } },
  pharmacology: { ar: "ارتباط المادة بالهدف", en: "Substance and target", labels: { ar: ["مادة", "مستقبل", "استجابة"], en: ["Substance", "Receptor", "Response"] } },
  assessment: { ar: "التواصل والتوثيق", en: "Communication and documentation", labels: { ar: ["استماع", "ملاحظة", "توثيق"], en: ["Listen", "Observe", "Document"] } },
  diagnostics: { ar: "الفحص وحدوده", en: "A test and its limits", labels: { ar: ["سؤال", "قياس", "سياق"], en: ["Question", "Measure", "Context"] } },
  specialties: { ar: "خريطة التخصصات", en: "Specialty map", labels: { ar: ["باطنة", "جراحة", "أطفال وصحة المرأة"], en: ["Medicine", "Surgery", "Child and women's health"] } },
  internal: { ar: "ربط الأجهزة والأدلة", en: "Systems and evidence", labels: { ar: ["جهاز", "دليل", "فريق"], en: ["System", "Evidence", "Team"] } },
  pediatrics: { ar: "التعلم عبر مراحل العمر", en: "Learning across life stages", labels: { ar: ["طفولة", "مراهقة", "رشد"], en: ["Childhood", "Adolescence", "Adulthood"] } },
  mental: { ar: "العوامل المتداخلة", en: "Interacting factors", labels: { ar: ["بيولوجي", "نفسي", "اجتماعي"], en: ["Biological", "Psychological", "Social"] } },
  emergency: { ar: "عمل الفريق والسلامة", en: "Teamwork and safety", labels: { ar: ["أدوار", "تواصل", "إشراف"], en: ["Roles", "Communication", "Supervision"] } },
  epidemiology: { ar: "سؤال على مستوى السكان", en: "A population-level question", labels: { ar: ["سكان", "قياس", "وقاية"], en: ["Population", "Measure", "Prevention"] } },
  research: { ar: "من سؤال البحث إلى النزاهة", en: "From research question to integrity", labels: { ar: ["سؤال", "منهج", "أخلاقيات"], en: ["Question", "Method", "Ethics"] } },
  membrane: { ar: "تركيب الغشاء البلازمي", en: "Plasma membrane structure", labels: { ar: ["رؤوس محبة للماء", "ذيول كارهة للماء", "بروتين متكامل"], en: ["Hydrophilic heads", "Hydrophobic tails", "Integral protein"] } },
};

function Artwork({ kind }: { kind: DiagramKey }) {
  const stroke = "hsl(var(--doctor-teal))";
  const accent = "hsl(var(--doctor-lime))";
  const soft = "hsl(var(--doctor-teal) / .14)";
  const common = { fill: "none", stroke, strokeWidth: 4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  switch (kind) {
    case "body":
      return <g {...common}><circle cx="120" cy="37" r="18" fill={soft} /><path d="M120 57v77m-30-52 30 12 30-12m-30 0v54m0 0-22 45m22-45 22 45" /><path d="M73 95h94" stroke={accent} strokeDasharray="6 7" /><path d="M120 16v165" stroke={accent} strokeDasharray="4 8" /></g>;
    case "water":
      return <g {...common}><circle cx="120" cy="92" r="34" fill={soft} /><circle cx="61" cy="48" r="23" fill={accent} /><circle cx="179" cy="48" r="23" fill={accent} /><path d="m95 69-17-13m84 0-17 13" /><text x="120" y="100" textAnchor="middle" fontSize="22" fill={stroke}>O</text><text x="61" y="56" textAnchor="middle" fontSize="18" fill={stroke}>H</text><text x="179" y="56" textAnchor="middle" fontSize="18" fill={stroke}>H</text></g>;
    case "cell":
      return <g {...common}><circle cx="120" cy="92" r="68" fill={soft} /><circle cx="120" cy="92" r="27" fill={accent} /><ellipse cx="76" cy="83" rx="15" ry="8" fill={accent} /><ellipse cx="163" cy="110" rx="18" ry="9" fill={accent} /><circle cx="89" cy="125" r="6" fill={stroke} /><circle cx="148" cy="63" r="6" fill={stroke} /></g>;
    case "membrane":
      return <g {...common}>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => {
          const x = 34 + i * 29;
          return <g key={i}>
            <circle cx={x} cy="55" r="8" fill={accent} />
            <circle cx={x} cy="126" r="8" fill={accent} />
            <path d={`M${x - 3} 64l-4 18m10-18 4 18m-10 26-4 18m10-18 4 18`} stroke={stroke} strokeWidth="3" />
          </g>;
        })}
        <rect x="105" y="45" width="30" height="91" rx="14" fill={soft} stroke={stroke} strokeWidth="4" />
        <path d="M114 68h12v43h-12z" fill={accent} stroke="none" />
        <circle cx="78" cy="92" r="5" fill={stroke} />
        <circle cx="163" cy="92" r="5" fill={stroke} />
      </g>;
    case "tissue":
      return <g {...common}>{[0, 1, 2, 3].map((i) => <g key={i} transform={`translate(${35 + (i % 2) * 92} ${35 + Math.floor(i / 2) * 72})`}><rect width="70" height="50" rx="8" fill={soft} /><path d="M8 12h54M8 24h54M8 36h54" stroke={i % 2 ? accent : stroke} strokeWidth="3" />{[0, 1, 2].map((n) => <circle key={n} cx={17 + n * 18} cy="24" r="4" fill={stroke} />)}</g>)}</g>;
    case "dna":
      return <g {...common}><path d="M75 25c90 35 90 94 0 135M165 25c-90 35-90 94 0 135" /><path d="M89 36h62M107 54h26M119 73h3M119 94h3M107 113h26M89 132h62" stroke={accent} /></g>;
    case "heart":
      return <g {...common}><path d="M120 136S57 97 74 61c10-20 35-14 46 5 11-19 36-25 46-5 17 36-46 75-46 75Z" fill={soft} /><path d="M39 116C18 34 64 18 100 33m41 0c37-15 82 1 60 83m-162 0c24 55 58 65 81 64m81-64c-24 55-58 65-81 64" stroke={accent} strokeDasharray="7 7" /></g>;
    case "lungs":
      return <g {...common}><path d="M120 27v57m0-20-25 24m25-24 25 24" /><path d="M94 72c-27 0-48 39-43 81 3 19 19 23 34 10 20-18 30-47 30-77m26-14c27 0 48 39 43 81-3 19-19 23-34 10-20-18-30-47-30-77" fill={soft} /><path d="M67 117c12-9 22-8 32 2m74-2c-12-9-22-8-32 2" stroke={accent} /></g>;
    case "digestive":
      return <g {...common}><path d="M120 23v41c0 13 22 11 30 24 12 17 3 42-15 46-21 5-38-15-27-31 7-10 23-5 25 4m-13 24v39c0 20-30 20-30 0s30-20 30 0m0-15c0-20 30-20 30 0s-30 20-30 0" fill={soft} /><path d="M120 64h18" stroke={accent} /></g>;
    case "bone":
      return <g {...common}><path d="M68 45c-14-14-31 7-16 20l52 54c-13 15 7 34 21 19l32-32c15-14-4-34-19-21l-51-53c-4-15-27-12-19 13Z" fill={soft} /><path d="M79 67 142 130M102 58l-24 24m52 24 24-24" stroke={accent} /></g>;
    case "biochemistry":
      return <g {...common}><circle cx="62" cy="88" r="23" fill={soft} /><path d="M85 88h48m-9-9 10 9-10 9" /><rect x="136" y="57" width="44" height="62" rx="14" fill={soft} /><text x="158" y="94" textAnchor="middle" fontSize="14" fill={stroke}>ATP</text><circle cx="195" cy="88" r="13" fill={accent} /></g>;
    case "renal":
      return <g {...common}><path d="M91 42c-34-9-53 26-39 68 12 35 39 41 54 18 13-19 7-30-4-42-12-13-7-29-11-44Zm57 0c34-9 53 26 39 68-12 35-39 41-54 18-13-19-7-30 4-42 12-13 7-29 11-44Z" fill={soft} /><path d="M120 62c-15 0-17 16-8 26s3 32 8 46m0-46c15-10 30 0 25 13s-13 17-25 17" stroke={accent} /></g>;
    case "neuron":
      return <g {...common}><circle cx="75" cy="89" r="22" fill={soft} /><path d="M58 73 34 48m27 23L42 39m48 38 22-24m-21 43 26 19m-43-4-18 27m39-20 52 0m0 0 30-24m-30 24 30 20m-30-20h39" /><circle cx="189" cy="80" r="5" fill={accent} /><circle cx="203" cy="116" r="5" fill={accent} /></g>;
    case "microbe":
      return <g {...common}><rect x="33" y="52" width="65" height="35" rx="18" fill={soft} /><path d="m46 52-8-13m31 13-2-16m22 20 10-12m-57 51-8 13m31-13-2 16m22-20 10 12" /><circle cx="61" cy="70" r="4" fill={accent} /><circle cx="80" cy="69" r="4" fill={accent} /><circle cx="151" cy="69" r="27" fill={soft} /><path d="m151 30 0-11m27 50h13m-40 27v12m-27-39h-11m58-27 8-9m-8 66 8 9m-48-66-8-9m8 66-8 9" /><path d="M183 131c28-15 34 24 7 29-19 4-33-5-26-18 4-7 10-8 19-11Z" fill={accent} /></g>;
    case "immunity":
      return <g {...common}><circle cx="72" cy="87" r="30" fill={soft} /><circle cx="159" cy="87" r="30" fill={accent} /><path d="M103 87h25m-9-9 10 9-10 9M159 56V37m-20 27-12-14m52 14 12-14" /><circle cx="72" cy="87" r="9" fill={accent} /></g>;
    case "pathology":
      return <g {...common}><path d="M32 68c26-24 45 20 70-2s46 13 74-7" /><path d="M32 118c24 18 45-19 70 2s48-17 74 7" stroke={accent} /><circle cx="58" cy="91" r="13" fill={soft} /><circle cx="111" cy="93" r="19" fill={soft} /><circle cx="172" cy="93" r="12" fill={soft} /></g>;
    case "pharmacology":
      return <g {...common}><path d="M49 45v39c0 12 18 12 18 0V45m-18 13h18" /><path d="M118 44v47m-18-47v47m-18-47v47m18 0v45m-18-45h36" /><circle cx="58" cy="137" r="11" fill={accent} /><path d="M144 85h47m-10-10 10 10-10 10" /><circle cx="205" cy="85" r="12" fill={soft} /></g>;
    case "assessment":
      return <g {...common}><path d="M42 43h105a12 12 0 0 1 12 12v53a12 12 0 0 1-12 12H90l-26 20v-20H42a12 12 0 0 1-12-12V55a12 12 0 0 1 12-12Z" fill={soft} /><path d="M55 69h72M55 88h57m-57 19h44" stroke={accent} /><rect x="175" y="52" width="37" height="70" rx="7" fill={soft} /><path d="m183 86 8 8 14-19" /></g>;
    case "diagnostics":
      return <g {...common}><path d="M50 40h33m-28 0v58l12 21 12-21V40m-24 49h24" fill={soft} /><path d="M108 119V63h58v56m-49-16 14-15 12 9 15-23" /><rect x="181" y="48" width="35" height="76" rx="5" fill={soft} /><path d="M189 63h19m-19 14h19m-19 14h19" stroke={accent} /></g>;
    case "specialties":
    case "internal":
    case "systems":
      return <g {...common}><circle cx="120" cy="87" r="26" fill={accent} /><circle cx="53" cy="49" r="18" fill={soft} /><circle cx="187" cy="49" r="18" fill={soft} /><circle cx="53" cy="128" r="18" fill={soft} /><circle cx="187" cy="128" r="18" fill={soft} /><path d="m68 58 31 18m42 0 31-18m-104 61 31-19m42 0 31 19" /></g>;
    case "pediatrics":
      return <g {...common}><circle cx="71" cy="59" r="13" fill={soft} /><path d="M71 73v51m0-33-20 17m20-17 19 17m-19 16-13 26m13-26 13 26" /><circle cx="122" cy="47" r="17" fill={accent} /><path d="M122 65v67m0-40-23 20m23-20 23 20m-23 20-17 24m17-24 17 24" /><circle cx="183" cy="37" r="20" fill={soft} /><path d="M183 59v75m0-44-22 21m22-21 22 21m-22 23-18 25m18-25 18 25" /></g>;
    case "mental":
      return <g {...common}><path d="M120 34c-31 0-49 21-49 50 0 20 11 32 24 42v17h50v-17c13-10 24-22 24-42 0-29-18-50-49-50Z" fill={soft} /><path d="M98 146h44m-38 12h32" /><circle cx="100" cy="82" r="6" fill={accent} /><circle cx="140" cy="82" r="6" fill={accent} /><path d="M100 82h40m-40 0 19 24 21-24" /></g>;
    case "emergency":
      return <g {...common}>{[62, 120, 178].map((x, i) => <g key={x}><circle cx={x} cy={55 + (i % 2) * 8} r="13" fill={i === 1 ? accent : soft} /><path d={`M${x} 69v47m-18-25h36m-18 25-15 27m15-27 15 27`} /></g>)}<path d="M80 87h22m36 0h22" stroke={accent} /></g>;
    case "epidemiology":
      return <g {...common}><path d="M42 137V93h25v44m16 0V68h25v69m16 0V46h25v91m16 0V80h25v57" fill={soft} /><path d="M42 137h150" /><path d="m48 80 43-22 39 8 42-30" stroke={accent} /><circle cx="91" cy="58" r="5" fill={accent} /><circle cx="130" cy="66" r="5" fill={accent} /><circle cx="172" cy="36" r="5" fill={accent} /></g>;
    case "research":
      return <g {...common}><rect x="31" y="63" width="51" height="47" rx="9" fill={soft} /><rect x="99" y="63" width="51" height="47" rx="9" fill={soft} /><rect x="167" y="63" width="51" height="47" rx="9" fill={accent} /><path d="M82 86h17m-7-8 8 8-8 8m50-8h17m-7-8 8 8-8 8" /><path d="M43 80h26m-26 13h19m48-13h26m-26 13h19m48-13h27m-27 13h19" stroke={stroke} /></g>;
    case "homeostasis":
      return <g {...common}><circle cx="120" cy="88" r="52" fill={soft} /><path d="M83 63a46 46 0 0 1 75-7m0 0v-20m0 20h-20M157 112a46 46 0 0 1-75 8m0 0v20m0-20h20" stroke={accent} /><circle cx="120" cy="88" r="16" fill={accent} /></g>;
    case "energy":
      return <g {...common}><path d="M42 88c0-34 44-50 81-36 45-16 88 7 88 36s-43 52-88 36C86 138 42 122 42 88Z" fill={soft} /><path d="M62 88c19-24 39 24 58 0s39 24 58 0" stroke={accent} /><circle cx="120" cy="88" r="7" fill={stroke} /></g>;
    default:
      return <g {...common}><circle cx="55" cy="87" r="20" fill={soft} /><circle cx="120" cy="87" r="20" fill={accent} /><circle cx="185" cy="87" r="20" fill={soft} /><path d="M75 87h25m-9-9 10 9-10 9m29-9h35m-9-9 10 9-10 9" /></g>;
  }
}

export function DoctorPortalIllustration({
  lessonId,
  language,
}: {
  lessonId: string;
  language: DoctorPortalLanguage;
}) {
  const kind = diagramByLesson[lessonId] ?? "systems";
  const item = text[kind];
  const isArabic = language === "ar";
  const labels = isArabic ? item.labels.ar : item.labels.en;
  const title = isArabic ? item.ar : item.en;
  return (
    <figure
      className="my-6 overflow-hidden rounded-[1.4rem] border border-[hsl(var(--doctor-teal)/.16)] bg-[hsl(var(--doctor-teal)/.035)] p-4 sm:p-5"
      dir={isArabic ? "rtl" : "ltr"}
      data-testid={`illustration-${lessonId}`}
    >
      <figcaption className="flex items-center justify-between gap-3">
        <span className="text-sm font-extrabold text-foreground">{title}</span>
        <span className="rounded-full bg-[hsl(var(--doctor-teal)/.09)] px-2.5 py-1 text-[10px] font-bold text-[hsl(var(--doctor-teal))]">
          {isArabic ? "رسم تعليمي أصلي" : "Original learning diagram"}
        </span>
      </figcaption>
      <div className="mx-auto mt-3 max-w-md">
        <svg viewBox="0 0 240 180" role="img" aria-label={title} className="h-40 w-full text-[hsl(var(--doctor-teal))] sm:h-48">
          <rect x="1" y="1" width="238" height="178" rx="22" fill="hsl(var(--doctor-teal) / .035)" />
          <Artwork kind={kind} />
        </svg>
      </div>
      <div className="mx-auto mt-2 grid max-w-xl grid-cols-3 gap-2">
        {labels.map((label, index) => (
          <div key={`${label}-${index}`} className="rounded-xl border border-border/70 bg-card px-2 py-2 text-center text-[11px] font-bold leading-5 text-muted-foreground">
            <span className="mb-1 inline-grid h-5 w-5 place-items-center rounded-full bg-[hsl(var(--doctor-teal)/.1)] text-[10px] text-[hsl(var(--doctor-teal))]">{index + 1}</span>
            <span className="block">{label}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}
