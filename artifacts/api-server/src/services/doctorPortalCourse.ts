export type DoctorPortalQuestion = {
  id: string;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
};

export type DoctorPortalLesson = {
  id: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
  sections: { heading: string; body: string }[];
  references: { title: string; url: string; license: string }[];
  questions: DoctorPortalQuestion[];
};

export type DoctorPortalModule = {
  id: string;
  title: string;
  description: string;
  lessons: DoctorPortalLesson[];
};

const anatomyReference = {
  title: "OpenStax Anatomy & Physiology 2e",
  url: "https://openstax.org/books/anatomy-and-physiology-2e/pages/1-introduction",
  license: "مرجع مفتوح؛ اقرأ شروط الإسناد والمشاركة غير التجارية في صفحة الكتاب",
};

const biologyReference = {
  title: "OpenStax Biology 2e",
  url: "https://openstax.org/books/biology-2e/pages/1-introduction",
  license: "مرجع مفتوح؛ اقرأ شروط الإسناد والمشاركة غير التجارية في صفحة الكتاب",
};

const chemistryReference = {
  title: "OpenStax Chemistry 2e",
  url: "https://openstax.org/books/chemistry-2e/pages/1-introduction",
  license: "مرجع مفتوح؛ اقرأ شروط الإسناد والمشاركة غير التجارية في صفحة الكتاب",
};

export const doctorPortalCourse = {
  title: "مدخل الطب البشري من الصفر",
  description:
    "مسار تأسيسي تعليمي يبدأ بالمفاهيم واللغة العلمية، ثم يبني فهمًا تدريجيًا للجسم. المحتوى للتعلم العام وليس للتشخيص أو علاج المرضى.",
  modules: [
    {
      id: "getting-started",
      title: "البداية وطريقة التفكير العلمي",
      description: "افهم خريطة التعلّم، وكيف نميّز المعرفة العلمية عن الرأي.",
      lessons: [
        {
          id: "learning-medicine",
          title: "كيف نتعلم الطب؟",
          summary: "تعرّف إلى الملاحظة والدليل وحدود المعلومات التعليمية.",
          estimatedMinutes: 8,
          sections: [
            {
              heading: "ابدأ بالسؤال لا بالحفظ",
              body: "ابدأ كل موضوع بسؤال واضح: ما الشيء الذي أريد فهمه؟ اربط المصطلح بمعناه ووظيفته، ثم اشرح الفكرة بكلماتك. الحفظ وحده لا يبيّن إن كنت تفهم العلاقة بين السبب والنتيجة.",
            },
            {
              heading: "ما الدليل العلمي؟",
              body: "المعلومة العلمية تُبنى على ملاحظات وطرق قابلة للفحص، وتُراجع عند ظهور دليل أفضل. فرّق بين كتاب تعليمي موثوق، وتجربة فردية، ومنشور مجهول المصدر. سجّل مصدر المعلومة وتاريخها عندما تكون قابلة للتغيّر.",
            },
            {
              heading: "حدود هذا المسار",
              body: "هذا المسار للتأسيس والدراسة فقط. لا يستخدم لاتخاذ قرار صحي أو تشخيص أو علاج شخص. عند وجود مشكلة صحية، يرجع الشخص إلى مختص مرخّص.",
            },
          ],
          references: [anatomyReference, biologyReference],
          questions: [
            {
              id: "learning-q1",
              prompt: "ما أفضل خطوة بعد قراءة مفهوم جديد؟",
              options: ["نسخه دون فهم", "شرحه بكلماتك وربطه بوظيفته", "حفظ عنوان الصفحة فقط"],
              correctOptionIndex: 1,
              explanation: "الشرح بكلماتك واستخدام المفهوم في سياقه يساعدان على التحقق من الفهم.",
            },
            {
              id: "learning-q2",
              prompt: "كيف نتعامل مع معلومة صحية متغيرة؟",
              options: ["نتجاهل تاريخها ومصدرها", "نتحقق من مصدر موثوق وتاريخ التحديث", "نكتفي بمنشور متداول"],
              correctOptionIndex: 1,
              explanation: "المصدر وتاريخ التحديث مهمان، خصوصًا للمعلومات التي تتغير مع الأبحاث.",
            },
            {
              id: "learning-q3",
              prompt: "هل هذا المسار بديل عن استشارة مختص؟",
              options: ["نعم دائمًا", "فقط في الحالات البسيطة", "لا، هو للتعلّم وليس للتشخيص أو العلاج"],
              correctOptionIndex: 2,
              explanation: "المحتوى تأسيسي ولا يقدّم رعاية صحية أو تشخيصًا.",
            },
          ],
        },
      ],
    },
    {
      id: "medical-language",
      title: "لغة الجسم والاتجاهات",
      description: "ابنِ مفردات ثابتة تساعد على وصف أجزاء الجسم ومواقعها.",
      lessons: [
        {
          id: "body-directions",
          title: "الوضع التشريحي والاتجاهات",
          summary: "تعلّم الوضع التشريحي والمستويات والاتجاهات الأساسية.",
          estimatedMinutes: 10,
          sections: [
            {
              heading: "الوضع التشريحي",
              body: "مرجع الوصف التشريحي هو جسم واقف، الوجه والعينان إلى الأمام، الذراعان بجانب الجسم، وراحَتا اليدين إلى الأمام. استخدام مرجع واحد يمنع الالتباس عند وصف اليمين واليسار أو القرب والبعد.",
            },
            {
              heading: "الاتجاهات الأساسية",
              body: "أمامي يعني باتجاه مقدمة الجسم، وخلفي باتجاه الظهر. علوي أقرب إلى الرأس، وسفلي أقرب إلى القدمين. إنسي أقرب إلى خط منتصف الجسم، ووحشي أبعد عنه. قريب وبعيد يصفان المسافة على الطرف من نقطة اتصاله بالجذع.",
            },
            {
              heading: "المستويات",
              body: "المستوى السهمي يقسم الجسم إلى يمين ويسار، والإكليلي إلى أمام وخلف، والمستعرض إلى أعلى وأسفل. هي طرق تخيّلية لتنظيم الوصف والصور الطبية، وليست شقوقًا حقيقية في الجسم.",
            },
          ],
          references: [anatomyReference],
          questions: [
            {
              id: "directions-q1",
              prompt: "في الوضع التشريحي، إلى أين تتجه راحَتا اليدين؟",
              options: ["إلى الخلف", "إلى الأمام", "إلى خط المنتصف"],
              correctOptionIndex: 1,
              explanation: "في الوضع التشريحي تكون راحَتا اليدين متجهتين إلى الأمام.",
            },
            {
              id: "directions-q2",
              prompt: "أي مستوى يقسم الجسم إلى جزء علوي وجزء سفلي؟",
              options: ["السهمي", "الإكليلي", "المستعرض"],
              correctOptionIndex: 2,
              explanation: "المستوى المستعرض يقسم الجسم إلى أجزاء علوية وسفلية.",
            },
            {
              id: "directions-q3",
              prompt: "ما معنى «إنسي»؟",
              options: ["أقرب إلى خط منتصف الجسم", "أقرب إلى سطح الجلد", "أبعد عن الرأس"],
              correctOptionIndex: 0,
              explanation: "إنسي يصف موقعًا أقرب إلى خط منتصف الجسم.",
            },
          ],
        },
      ],
    },
    {
      id: "chemistry-basics",
      title: "أساسيات الكيمياء للحياة",
      description: "تعرّف إلى المادة والذرات والجزيئات والماء قبل دراسة التفاعلات الحيوية.",
      lessons: [
        {
          id: "matter-and-water",
          title: "من الذرة إلى الماء",
          summary: "ميّز بين الذرة والجزيء، وتعرّف إلى أهمية الماء للحياة.",
          estimatedMinutes: 9,
          sections: [
            {
              heading: "الذرة والعنصر",
              body: "الذرة وحدة صغيرة من عنصر كيميائي. العنصر مادة تتكوّن من نوع واحد من الذرات، مثل الأكسجين أو الكربون. لا تحتاج الآن إلى حفظ تفاصيل الجسيمات؛ المهم أن الذرات ترتبط بطرق مختلفة لتكوين مواد.",
            },
            {
              heading: "الجزيئات والروابط",
              body: "الجزيء يتكوّن عندما ترتبط ذرتان أو أكثر. ترتيب الذرات ونوع الروابط يؤثران في خواص المادة. الماء مثال مألوف لجزيء يتكون من الهيدروجين والأكسجين، وله خصائص تساعد على نقل المواد ووقوع تفاعلات كثيرة.",
            },
            {
              heading: "الماء والبيئة الداخلية",
              body: "الماء يذيب مواد كثيرة ويساعد على انتقالها داخل الجسم. هذا وصف تأسيسي فقط؛ تفاصيل التوازن الكيميائي والـ pH تُدرس لاحقًا مع أساسيات الكيمياء الحيوية.",
            },
          ],
          references: [chemistryReference, biologyReference],
          questions: [
            {
              id: "water-q1",
              prompt: "ما الجزيء؟",
              options: ["نوع واحد من الأنسجة", "ذرات مرتبطة معًا", "عضو كامل"],
              correctOptionIndex: 1,
              explanation: "الجزيء يتكون من ذرتين أو أكثر مرتبطتين.",
            },
            {
              id: "water-q2",
              prompt: "ممّ يتكوّن الماء؟",
              options: ["ذرات هيدروجين وأكسجين", "ذرات كربون وحديد فقط", "خلايا متخصصة"],
              correctOptionIndex: 0,
              explanation: "الماء جزيء من الهيدروجين والأكسجين.",
            },
            {
              id: "water-q3",
              prompt: "لماذا ندرس المادة قبل تفاصيل الجسم؟",
              options: ["لأن الجسم لا يحتوي مواد", "لأن الخلايا والأنسجة تتكون من مواد وتفاعلات", "للاستغناء عن التشريح"],
              correctOptionIndex: 1,
              explanation: "فهم المادة يساعد على بناء فهم الخلايا والتفاعلات الحيوية.",
            },
          ],
        },
      ],
    },
    {
      id: "cells-and-tissues",
      title: "الخلية والأنسجة",
      description: "تدرّج من الخلية إلى النسيج، ثم إلى أعضاء الجسم.",
      lessons: [
        {
          id: "cell-basics",
          title: "الخلية: وحدة البناء",
          summary: "استكشف الغشاء والسيتوبلازم والنواة والعضيات بصورة أولية.",
          estimatedMinutes: 10,
          sections: [
            {
              heading: "حدود الخلية",
              body: "الغشاء الخلوي يحدّ الخلية وينظّم مرور مواد كثيرة بينها وبين محيطها. داخل الخلية سيتوبلازم توجد فيه مكوّنات متنوعة. تركيب الخلية يختلف بحسب نوعها ووظيفتها.",
            },
            {
              heading: "مكوّنات تؤدي أدوارًا",
              body: "النواة تحتوي المادة الوراثية في الخلايا التي لها نواة. الميتوكوندريا تشارك في تحويل الطاقة الكيميائية التي تستخدمها الخلية. الريبوسومات تشارك في صنع البروتينات. هذه أوصاف تمهيدية وليست شرحًا تفصيليًا للتفاعلات.",
            },
            {
              heading: "من الخلية إلى الجسم",
              body: "خلايا متشابهة في خصائصها قد تتعاون في تكوين نسيج، وتعمل الأنسجة معًا ضمن عضو، وتتعاون الأعضاء ضمن أجهزة. توجد استثناءات وتنوعات، لذلك نستخدم هذا التسلسل كخريطة أولية.",
            },
          ],
          references: [biologyReference, anatomyReference],
          questions: [
            {
              id: "cell-q1",
              prompt: "ما البنية التي تحدّ الخلية وتنظم مرور مواد كثيرة؟",
              options: ["الغشاء الخلوي", "العظم", "المستوى السهمي"],
              correctOptionIndex: 0,
              explanation: "الغشاء الخلوي يحيط بالخلية ويساعد على تنظيم التبادل.",
            },
            {
              id: "cell-q2",
              prompt: "أي مكوّن يشارك في صنع البروتينات؟",
              options: ["الريبوسومات", "المفاصل", "الأوعية"],
              correctOptionIndex: 0,
              explanation: "الريبوسومات مواقع رئيسية لصنع البروتينات.",
            },
            {
              id: "cell-q3",
              prompt: "ما الترتيب التعليمي الأقرب من الأصغر إلى الأكبر؟",
              options: ["عضو، خلية، نسيج", "خلية، نسيج، عضو", "جهاز، عضو، خلية"],
              correctOptionIndex: 1,
              explanation: "الخلايا تتجمع في أنسجة، والأنسجة تكوّن أعضاء.",
            },
          ],
        },
        {
          id: "tissue-types",
          title: "الأنسجة الأربعة",
          summary: "تعرّف إلى التصنيف التمهيدي للأنسجة ووظائفها العامة.",
          estimatedMinutes: 8,
          sections: [
            {
              heading: "أربعة أنواع رئيسية",
              body: "التصنيف التمهيدي الشائع يضم النسيج الطلائي والضام والعضلي والعصبي. قد يحتوي العضو الواحد على أكثر من نوع من الأنسجة تعمل معًا.",
            },
            {
              heading: "الفكرة وراء كل نوع",
              body: "النسيج الطلائي يغطي أسطحًا ويبطّن تجاويفًا. النسيج الضام يدعم ويربط ويشمل أنواعًا متعددة. النسيج العضلي ينقبض، والنسيج العصبي يستقبل المعلومات وينقل الإشارات.",
            },
            {
              heading: "التصنيف بداية لا نهاية",
              body: "هذه أوصاف واسعة للتعرّف الأولي. في دراسة الأنسجة لاحقًا، تُفهم الأنواع الفرعية اعتمادًا على شكل الخلايا وموقعها ووظيفتها.",
            },
          ],
          references: [anatomyReference],
          questions: [
            {
              id: "tissue-q1",
              prompt: "أي نسيج يرتبط باستقبال الإشارات ونقلها؟",
              options: ["العصبي", "الطلائي", "الضام"],
              correctOptionIndex: 0,
              explanation: "النسيج العصبي متخصص في استقبال المعلومات ونقل الإشارات.",
            },
            {
              id: "tissue-q2",
              prompt: "أي نسيج ينقبض؟",
              options: ["العضلي", "الطلائي", "الضام"],
              correctOptionIndex: 0,
              explanation: "الانقباض من الخصائص الأساسية للنسيج العضلي.",
            },
            {
              id: "tissue-q3",
              prompt: "هل يتكوّن كل عضو من نوع واحد فقط من الأنسجة؟",
              options: ["نعم، دائمًا", "لا، قد تتعاون عدة أنسجة", "لا توجد أنسجة في الأعضاء"],
              correctOptionIndex: 1,
              explanation: "الأعضاء غالبًا تضم أنسجة مختلفة تؤدي وظائف متكاملة.",
            },
          ],
        },
      ],
    },
    {
      id: "body-function",
      title: "كيف يحافظ الجسم على التوازن؟",
      description: "مدخل إلى وظائف الأعضاء والاتزان الداخلي والتغذية الراجعة.",
      lessons: [
        {
          id: "homeostasis",
          title: "الاتزان الداخلي",
          summary: "افهم كيف يحافظ الجسم على ظروف داخلية ضمن نطاقات مناسبة.",
          estimatedMinutes: 9,
          sections: [
            {
              heading: "ليس ثباتًا جامدًا",
              body: "الاتزان الداخلي هو تنظيم متواصل لظروف الجسم الداخلية ضمن نطاقات مناسبة، وليس تثبيت كل قيمة على رقم واحد. تتعاون أجهزة الجسم وتستجيب للتغيرات للحفاظ على أداء الخلايا.",
            },
            {
              heading: "التغذية الراجعة السلبية",
              body: "في حلقة تغذية راجعة سلبية، تُرصد تغيرات عن نطاق مرجعي وتُفعّل استجابة تقلّل هذا التغير عادةً. تُستخدم هذه الفكرة لشرح كثير من آليات التنظيم، لكن تفاصيل كل آلية تُدرس من مصادرها.",
            },
            {
              heading: "اقرأها كحلقة",
              body: "لتبسيط أي مثال، ابحث عن: المتغير الذي يتغير، وما الذي يرصد التغير، ومركز التنسيق، والاستجابة. هذا إطار تعليمي، ولا يكفي لتفسير حالة صحية فردية.",
            },
          ],
          references: [anatomyReference],
          questions: [
            {
              id: "homeostasis-q1",
              prompt: "هل الاتزان الداخلي يعني عدم حدوث أي تغير؟",
              options: ["نعم", "لا، هو تنظيم ديناميكي ضمن نطاقات", "يعني توقف وظائف الجسم"],
              correctOptionIndex: 1,
              explanation: "الجسم يتغير باستمرار وينظم ظروفه ضمن نطاقات ملائمة.",
            },
            {
              id: "homeostasis-q2",
              prompt: "ماذا تفعل التغذية الراجعة السلبية عادةً؟",
              options: ["تزيد التغير بلا حدود", "تقاوم التغير عن النطاق المرجعي", "تمنع التواصل بين الأجهزة"],
              correctOptionIndex: 1,
              explanation: "التغذية الراجعة السلبية تقلّل الانحراف عن النطاق المرجعي عادةً.",
            },
            {
              id: "homeostasis-q3",
              prompt: "أي سؤال يساعد على تحليل حلقة تنظيمية؟",
              options: ["ما المتغير الذي يتغير؟", "ما لون الكتاب؟", "من كتب أول ملاحظة؟"],
              correctOptionIndex: 0,
              explanation: "تحديد المتغير نقطة بداية عملية لفهم حلقة التنظيم.",
            },
          ],
        },
      ],
    },
    {
      id: "systems-map",
      title: "خريطة أجهزة الجسم",
      description: "نظرة أولى على الأجهزة وعلاقاتها دون الدخول في التشخيص أو العلاج.",
      lessons: [
        {
          id: "organ-systems",
          title: "الأجهزة تعمل معًا",
          summary: "تعرّف إلى خريطة عامة لأجهزة الجسم وأهمية التكامل بينها.",
          estimatedMinutes: 10,
          sections: [
            {
              heading: "الجسم منظومة متعاونة",
              body: "يضم الجسم أجهزة مثل الهيكلي والعضلي والعصبي والدوري والتنفسي والهضمي والبولي والغدد الصماء والمناعي. هذا التقسيم يساعد على التعلم، لكنه لا يعني أن كل جهاز يعمل منفردًا.",
            },
            {
              heading: "من الخريطة إلى التفصيل",
              body: "ابدأ لكل جهاز بأربعة أسئلة تعليمية: ما مكوّناته؟ ما وظيفته العامة؟ كيف يتواصل مع الأجهزة الأخرى؟ وما مستوى التنظيم الذي أدرسه الآن: خلية أم نسيج أم عضو؟",
            },
            {
              heading: "مراجعة ما تعلمته",
              body: "قبل الانتقال إلى دراسة تفصيلية، تأكد من فهم الاتجاهات التشريحية، والخلية والأنسجة، وفكرة الاتزان الداخلي. بعد ذلك يمكن توسيع المسار إلى التشريح ووظائف الأعضاء والكيمياء الحيوية وعلم الأنسجة.",
            },
          ],
          references: [anatomyReference],
          questions: [
            {
              id: "systems-q1",
              prompt: "لماذا نقسم الجسم إلى أجهزة عند الدراسة؟",
              options: ["لتسهيل تنظيم التعلم", "لأن الأجهزة لا تتواصل", "لإلغاء دور الخلايا"],
              correctOptionIndex: 0,
              explanation: "التقسيم أداة تعليمية لتنظيم المعلومات، مع بقاء الأجهزة متكاملة.",
            },
            {
              id: "systems-q2",
              prompt: "ما السؤال المناسب عند بداية دراسة جهاز؟",
              options: ["ما مكوناته ووظيفته العامة؟", "ما لون الرسم؟", "كم صفحة في الكتاب؟"],
              correctOptionIndex: 0,
              explanation: "المكونات والوظيفة العامة تساعدان على بناء خريطة ذهنية للجهاز.",
            },
            {
              id: "systems-q3",
              prompt: "هل هذا المسار يغطي كل تفاصيل الطب البشري؟",
              options: ["نعم، هو بديل عن دراسة الطب", "لا، هو تأسيس أولي يمهّد لدراسة أوسع", "نعم، ويقدّم إرشادات علاجية"],
              correctOptionIndex: 1,
              explanation: "هذا منهج تمهيدي قصير، وليس برنامجًا طبيًا كاملًا أو تدريبًا سريريًا.",
            },
          ],
        },
      ],
    },
  ],
} satisfies {
  title: string;
  description: string;
  modules: DoctorPortalModule[];
};

export function findDoctorPortalLesson(lessonId: string): DoctorPortalLesson | undefined {
  return doctorPortalCourse.modules
    .flatMap((module) => module.lessons)
    .find((lesson) => lesson.id === lessonId);
}

export function publicDoctorPortalCourse() {
  return {
    ...doctorPortalCourse,
    modules: doctorPortalCourse.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map(({ questions, ...lesson }) => ({
        ...lesson,
        questions: questions.map(({ id, prompt, options }) => ({ id, prompt, options })),
      })),
    })),
  };
}

export function normalizeDoctorPortalPhone(value: unknown): string {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00966")) return `+${digits.slice(2)}`;
  if (digits.startsWith("966")) return `+${digits}`;
  if (digits.startsWith("05")) return `+966${digits.slice(1)}`;
  if (digits.startsWith("5") && digits.length === 9) return `+966${digits}`;
  return `+${digits}`;
}

export function gradeDoctorPortalQuiz(
  lesson: DoctorPortalLesson,
  answers: { questionId: string; selectedOptionIndex: number }[],
) {
  const byId = new Map(answers.map((answer) => [answer.questionId, answer]));
  if (byId.size !== answers.length || answers.length !== lesson.questions.length) return null;
  if (lesson.questions.some((question) => !byId.has(question.id))) return null;

  const results = lesson.questions.map((question) => {
    const selectedOptionIndex = byId.get(question.id)!.selectedOptionIndex;
    return {
      questionId: question.id,
      selectedOptionIndex,
      correctOptionIndex: question.correctOptionIndex,
      isCorrect: selectedOptionIndex === question.correctOptionIndex,
      explanation: question.explanation,
    };
  });
  return {
    score: results.filter((result) => result.isCorrect).length,
    total: lesson.questions.length,
    results,
  };
}
