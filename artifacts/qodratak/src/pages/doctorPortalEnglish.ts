import {
  doctorPortalEnglishYearLessons,
  doctorPortalEnglishYearModules,
} from "./doctorPortalEnglishYears";
import {
  doctorPortalCourseLessonEnglish,
  doctorPortalCourseLessonModules,
} from "./doctorPortalCourseLessonsEnglish";

export type DoctorPortalLanguage = "ar" | "en";

type EnglishQuestion = {
  prompt: string;
  options: string[];
  explanation: string;
};

export type EnglishLesson = {
  title: string;
  summary: string;
  sections: { heading: string; body: string }[];
  questions: Record<string, EnglishQuestion>;
};

export const doctorPortalEnglish = {
  course: {
    title: "Medical Learning Path · Six Study Years",
    description:
      "A general learning path from foundations through six study stages. University curricula differ; this material does not qualify anyone to practice or provide diagnosis or treatment.",
  },
  modules: {
    "getting-started": {
      title: "Getting Started and Scientific Thinking",
      description: "Learn how to study and distinguish evidence from opinion.",
    },
    "medical-language": {
      title: "Medical Language and Directions",
      description: "Build a consistent vocabulary for describing body structures.",
    },
    "chemistry-basics": {
      title: "Chemistry for Life",
      description: "Start with matter, atoms, molecules, and water.",
    },
    "cells-and-tissues": {
      title: "Cells and Tissues",
      description: "Follow the organization from cells to tissues and organs.",
    },
    "body-function": {
      title: "How the Body Maintains Balance",
      description: "An introduction to body function and homeostasis.",
    },
    "systems-map": {
      title: "A Map of the Body Systems",
      description: "See how body systems work together.",
    },
    "cellular-foundations": {
      title: "Genes and Energy Inside the Cell",
      description: "An introduction to genetic information and cellular energy.",
    },
    "circulation-and-digestion": {
      title: "Circulation, Breathing, and Digestion",
      description: "An introduction to transport, gas exchange, and using nutrients.",
    },
    ...doctorPortalEnglishYearModules,
    ...doctorPortalCourseLessonModules,
  },
  lessons: {
    "learning-medicine": {
      title: "How Do We Learn Medicine?",
      summary: "Explore observation, evidence, and the limits of educational information.",
      sections: [
        {
          heading: "Start with a question, not memorization",
          body: "Begin each topic with a clear question: what do I want to understand? Connect each term to its meaning and role, then explain the idea in your own words. Memorizing alone does not show whether you understand cause and effect.",
        },
        {
          heading: "What counts as scientific evidence?",
          body: "Scientific knowledge is built from observations and methods that can be examined, and it is revised when better evidence appears. Distinguish a reliable educational reference from a personal anecdote or an anonymous post. Record the source and its date when information may change.",
        },
        {
          heading: "The limits of this learning path",
          body: "This path is for introductory study only. It must not be used to make health decisions, diagnose, or treat anyone. A person with a health concern should consult a licensed professional.",
        },
      ],
      questions: {
        "learning-q1": {
          prompt: "What is a useful next step after reading a new concept?",
          options: ["Copy it without understanding", "Explain it in your own words and connect it to its role", "Memorize only the page title"],
          explanation: "Explaining a concept in your own words and using it in context helps check understanding.",
        },
        "learning-q2": {
          prompt: "How should we handle health information that can change?",
          options: ["Ignore its source and date", "Check a reliable source and its update date", "Rely on a widely shared post"],
          explanation: "The source and update date matter, especially for information that changes with research.",
        },
        "learning-q3": {
          prompt: "Is this learning path a substitute for consulting a professional?",
          options: ["Yes, always", "Only in simple cases", "No, it is for learning, not diagnosis or treatment"],
          explanation: "This is introductory educational material, not diagnosis or patient care.",
        },
      },
    },
    "body-directions": {
      title: "Anatomical Position and Directional Terms",
      summary: "Learn the anatomical position, body planes, and basic directions.",
      sections: [
        {
          heading: "Anatomical position",
          body: "The reference position for anatomical description is a standing body facing forward, with the eyes looking ahead, arms at the sides, and palms facing forward. Using one reference prevents confusion when describing right and left, or near and far.",
        },
        {
          heading: "Basic directions",
          body: "Anterior means toward the front of the body; posterior means toward the back. Superior is nearer the head; inferior is nearer the feet. Medial is nearer the body's midline; lateral is farther from it. Proximal and distal describe distance along a limb relative to its attachment to the trunk.",
        },
        {
          heading: "Body planes",
          body: "The sagittal plane divides the body into right and left portions; the frontal (coronal) plane divides front and back; and the transverse plane divides upper and lower portions. These are imaginary reference planes used in descriptions and medical images, not actual cuts in the body.",
        },
      ],
      questions: {
        "directions-q1": {
          prompt: "In anatomical position, which way do the palms face?",
          options: ["Backward", "Forward", "Toward the midline"],
          explanation: "In anatomical position, the palms face forward.",
        },
        "directions-q2": {
          prompt: "Which plane divides the body into upper and lower portions?",
          options: ["Sagittal", "Frontal", "Transverse"],
          explanation: "The transverse plane separates upper and lower portions.",
        },
        "directions-q3": {
          prompt: "What does “medial” mean?",
          options: ["Closer to the body's midline", "Closer to the skin", "Farther from the head"],
          explanation: "Medial describes a position closer to the body's midline.",
        },
      },
    },
    "matter-and-water": {
      title: "From Atoms to Water",
      summary: "Distinguish atoms from molecules and learn why water matters to life.",
      sections: [
        {
          heading: "Atoms and elements",
          body: "An atom is a small unit of a chemical element. An element consists of one kind of atom, such as oxygen or carbon. You do not need to memorize particle details yet; the key idea is that atoms combine in different ways to form substances.",
        },
        {
          heading: "Molecules and bonds",
          body: "A molecule forms when two or more atoms bond. The arrangement of atoms and the types of bonds affect a substance's properties. Water is a familiar molecule made of hydrogen and oxygen; its properties support transport and many reactions.",
        },
        {
          heading: "Water and the internal environment",
          body: "Water dissolves many substances and helps move them through the body. This is only an introduction; chemical balance and pH are studied later with biochemistry foundations.",
        },
      ],
      questions: {
        "water-q1": {
          prompt: "What is a molecule?",
          options: ["One type of tissue", "Atoms bonded together", "A complete organ"],
          explanation: "A molecule contains two or more bonded atoms.",
        },
        "water-q2": {
          prompt: "What elements make up water?",
          options: ["Hydrogen and oxygen", "Only carbon and iron", "Specialized cells"],
          explanation: "Water is a molecule made of hydrogen and oxygen.",
        },
        "water-q3": {
          prompt: "Why study matter before the body's details?",
          options: ["Because the body contains no substances", "Because cells and tissues are made of substances and reactions", "To avoid studying anatomy"],
          explanation: "Understanding matter helps build an understanding of cells and biological reactions.",
        },
      },
    },
    "cell-basics": {
      title: "The Cell: A Basic Unit",
      summary: "Meet the membrane, cytoplasm, nucleus, and organelles.",
      sections: [
        {
          heading: "The cell boundary",
          body: "The cell membrane surrounds the cell and regulates the movement of many substances between the cell and its surroundings. The cytoplasm contains diverse components. Cell structure varies according to cell type and function.",
        },
        {
          heading: "Components with different roles",
          body: "In cells that have a nucleus, the nucleus contains genetic material. Mitochondria help convert chemical energy used by the cell. Ribosomes participate in making proteins. These are introductory descriptions, not detailed explanations of the reactions.",
        },
        {
          heading: "From cells to the body",
          body: "Cells with similar properties may work together in a tissue; tissues work together in an organ; and organs cooperate in body systems. There are variations and exceptions, so use this sequence as an initial map.",
        },
      ],
      questions: {
        "cell-q1": {
          prompt: "Which structure surrounds a cell and regulates many exchanges?",
          options: ["Cell membrane", "Bone", "Sagittal plane"],
          explanation: "The cell membrane surrounds the cell and helps regulate exchange.",
        },
        "cell-q2": {
          prompt: "Which component participates in making proteins?",
          options: ["Ribosomes", "Joints", "Blood vessels"],
          explanation: "Ribosomes are key sites of protein synthesis.",
        },
        "cell-q3": {
          prompt: "Which sequence goes from smaller to larger?",
          options: ["Organ, cell, tissue", "Cell, tissue, organ", "System, organ, cell"],
          explanation: "Cells organize into tissues, and tissues form organs.",
        },
      },
    },
    "tissue-types": {
      title: "The Four Basic Tissue Types",
      summary: "Learn the introductory classification of tissues and their general roles.",
      sections: [
        {
          heading: "Four major types",
          body: "A common introductory classification includes epithelial, connective, muscle, and nervous tissue. One organ can contain several tissue types working together.",
        },
        {
          heading: "The general idea behind each type",
          body: "Epithelial tissue covers surfaces and lines cavities. Connective tissue supports and connects, and includes many subtypes. Muscle tissue contracts, while nervous tissue receives information and carries signals.",
        },
        {
          heading: "A starting classification",
          body: "These are broad descriptions for an initial introduction. Histology later examines subtypes using cell shape, location, and function.",
        },
      ],
      questions: {
        "tissue-q1": {
          prompt: "Which tissue is specialized for receiving information and carrying signals?",
          options: ["Nervous", "Epithelial", "Connective"],
          explanation: "Nervous tissue specializes in receiving information and transmitting signals.",
        },
        "tissue-q2": {
          prompt: "Which tissue contracts?",
          options: ["Muscle", "Epithelial", "Connective"],
          explanation: "Contraction is a key property of muscle tissue.",
        },
        "tissue-q3": {
          prompt: "Does every organ contain only one tissue type?",
          options: ["Yes, always", "No, several tissues may work together", "Organs do not contain tissues"],
          explanation: "Organs commonly contain different tissues that perform coordinated functions.",
        },
      },
    },
    homeostasis: {
      title: "Homeostasis",
      summary: "Understand how the body keeps internal conditions within suitable ranges.",
      sections: [
        {
          heading: "Not rigid stillness",
          body: "Homeostasis is the ongoing regulation of internal conditions within suitable ranges, not keeping every value at one exact number. Body systems cooperate and respond to change to support cell function.",
        },
        {
          heading: "Negative feedback",
          body: "In a negative-feedback loop, a change away from a reference range is detected and a response is activated that usually reduces that change. This idea explains many regulatory mechanisms, but each mechanism should be studied from its own sources.",
        },
        {
          heading: "Read it as a loop",
          body: "To simplify an example, identify the changing variable, what detects the change, the coordinating center, and the response. This is a learning framework and is not enough to explain an individual health condition.",
        },
      ],
      questions: {
        "homeostasis-q1": {
          prompt: "Does homeostasis mean that no change occurs?",
          options: ["Yes", "No; it is dynamic regulation within ranges", "It means body functions stop"],
          explanation: "The body changes continuously and regulates conditions within suitable ranges.",
        },
        "homeostasis-q2": {
          prompt: "What does negative feedback usually do?",
          options: ["Increase change without limit", "Counter a change away from the reference range", "Prevent communication between systems"],
          explanation: "Negative feedback usually reduces deviation from a reference range.",
        },
        "homeostasis-q3": {
          prompt: "Which question helps analyze a regulatory loop?",
          options: ["Which variable is changing?", "What color is the book?", "Who wrote the first note?"],
          explanation: "Identifying the changing variable is a practical starting point.",
        },
      },
    },
    "organ-systems": {
      title: "Body Systems Work Together",
      summary: "Explore a general map of body systems and why they are integrated.",
      sections: [
        {
          heading: "The body is a coordinated system",
          body: "The body includes systems such as the skeletal, muscular, nervous, circulatory, respiratory, digestive, urinary, endocrine, and immune systems. This classification helps organize learning, but it does not mean that each system works alone.",
        },
        {
          heading: "From overview to detail",
          body: "For each system, begin with four learning questions: What are its components? What is its general function? How does it interact with other systems? What level am I studying now: cell, tissue, or organ?",
        },
        {
          heading: "Review before moving on",
          body: "Before detailed study, check your understanding of anatomical directions, cells and tissues, and homeostasis. Then expand into anatomy, physiology, biochemistry, and histology.",
        },
      ],
      questions: {
        "systems-q1": {
          prompt: "Why do we divide the body into systems when studying?",
          options: ["To organize learning", "Because systems never communicate", "To remove the role of cells"],
          explanation: "The classification organizes information while the systems remain integrated.",
        },
        "systems-q2": {
          prompt: "What is a useful question when beginning a body system?",
          options: ["What are its components and general function?", "What color is the diagram?", "How many pages are in the book?"],
          explanation: "Components and general function help build a mental map of a system.",
        },
        "systems-q3": {
          prompt: "Does this introductory path cover every detail of human medicine?",
          options: ["Yes, it replaces medical study", "No, it is an introduction to broader study", "Yes, it gives treatment instructions"],
          explanation: "This is a short introductory path, not a complete medical program or clinical training.",
        },
      },
    },
    "dna-to-protein": {
      title: "From DNA to Protein",
      summary: "Follow how genetic information is used to make proteins.",
      sections: [
        {
          heading: "DNA carries genetic information",
          body: "DNA is made of units called nucleotides, and their sequence stores genetic information. A gene is a segment of DNA whose instructions are used to produce a functional product, often a protein or an RNA molecule. A gene does not have the same effect in every cell or condition.",
        },
        {
          heading: "From transcription to translation",
          body: "During transcription, a cell makes an RNA copy of a selected gene sequence. Ribosomes then read RNA information during translation and connect amino acids in a particular order to form a protein chain. RNA differs from DNA in several ways, including using uracil instead of thymine.",
        },
        {
          heading: "Gene expression and variation",
          body: "Cells can regulate which genes they use, so cells may differ even when they contain the same genetic material. Changes can occur in DNA sequence, but their effects depend on location, type, and cellular context. The word “mutation” alone does not establish a health outcome.",
        },
      ],
      questions: {
        "dna-q1": {
          prompt: "What is a general role of DNA?",
          options: ["Storing genetic information", "Forming the cell membrane by itself", "Transporting oxygen in blood"],
          explanation: "DNA stores genetic information that cells use under cellular regulation.",
        },
        "dna-q2": {
          prompt: "What is the direct product of transcription?",
          options: ["An RNA copy of a DNA sequence", "A complete new cell", "A lipid molecule"],
          explanation: "Transcription produces an RNA molecule using DNA as a template.",
        },
        "dna-q3": {
          prompt: "Which base is used in RNA instead of thymine?",
          options: ["Uracil", "Calcium", "Glucose"],
          explanation: "RNA uses uracil, while DNA uses thymine.",
        },
      },
    },
    "cellular-energy": {
      title: "How Cells Obtain Energy",
      summary: "Meet ATP and a simplified outline of cellular respiration.",
      sections: [
        {
          heading: "ATP transfers usable energy",
          body: "Cells use ATP to transfer energy to reactions that need it, such as building molecules or moving substances across membranes. ATP is not a long-term store of all the body's energy; it is continually made and used according to cellular needs.",
        },
        {
          heading: "The start of glucose breakdown",
          body: "Glycolysis begins in the cytosol, where glucose is converted through a series of steps into smaller molecules while a limited amount of ATP is produced. This pathway can occur with or without oxygen, but later steps depend on the cell's conditions.",
        },
        {
          heading: "Aerobic respiration and mitochondria",
          body: "In cells carrying out aerobic respiration, later stages of energy extraction occur in mitochondria. Electrons move through the electron transport chain in the inner membrane, and oxygen acts as the final electron acceptor. This is an introduction; biochemical details come later.",
        },
      ],
      questions: {
        "energy-q1": {
          prompt: "What is a main role of ATP in a cell?",
          options: ["Transferring usable energy to reactions", "Storing all energy for years", "Carrying genetic information"],
          explanation: "ATP transfers energy that cells use for their activities.",
        },
        "energy-q2": {
          prompt: "Where does glycolysis begin?",
          options: ["In the cytosol", "Inside the cell nucleus", "Inside a bone cavity"],
          explanation: "The steps of glycolysis take place in the cytosol.",
        },
        "energy-q3": {
          prompt: "What role does oxygen play in the aerobic electron transport chain?",
          options: ["Final electron acceptor", "Source of genetic information", "An enzyme that copies DNA"],
          explanation: "Oxygen accepts electrons at the end of the chain during aerobic respiration.",
        },
      },
    },
    "circulation-basics": {
      title: "The Basics of Circulation",
      summary: "Meet the heart, vessels, and blood as cooperating parts of a transport system.",
      sections: [
        {
          heading: "The heart and blood vessels",
          body: "The heart pumps blood through a network of vessels. Arteries carry blood away from the heart, veins return blood toward it, and capillaries allow substances to exchange between blood and tissues. This is a general rule; pathways are studied in more detail in anatomy.",
        },
        {
          heading: "What does blood transport?",
          body: "Blood helps transport oxygen, nutrients, and hormones, and carries some waste products toward organs that process them. Blood has different components and functions, so circulation should not be reduced to oxygen transport alone.",
        },
        {
          heading: "Working with other systems",
          body: "The circulatory system works with the respiratory system to obtain oxygen and remove carbon dioxide, and with the digestive system to distribute absorbed substances. This is a general learning model, not a way to interpret an individual's symptoms.",
        },
      ],
      questions: {
        "circulation-q1": {
          prompt: "What is the heart's main role in circulation?",
          options: ["Pumping blood", "Producing air for the lungs", "Digesting food"],
          explanation: "The heart pumps blood through blood vessels.",
        },
        "circulation-q2": {
          prompt: "Where do veins generally return blood?",
          options: ["Toward the heart", "Only to the skin surface", "Out of the body"],
          explanation: "Veins return blood toward the heart.",
        },
        "circulation-q3": {
          prompt: "Which system works with circulation in oxygen and carbon dioxide exchange?",
          options: ["The respiratory system", "The skeletal system alone", "The visual system"],
          explanation: "The circulatory and respiratory systems work together to transport and exchange gases.",
        },
      },
    },
    "respiration-basics": {
      title: "Breathing and Gas Exchange",
      summary: "Distinguish air movement from gas exchange in the lungs.",
      sections: [
        {
          heading: "Ventilation and gas exchange",
          body: "Ventilation is the movement of air into and out of the lungs. Gas exchange takes place between air in the alveoli and blood in the surrounding capillaries. The two terms are related, but they do not describe the same process.",
        },
        {
          heading: "Oxygen and carbon dioxide",
          body: "Oxygen moves from the alveoli into blood, while carbon dioxide moves from blood into the alveoli and leaves during exhalation. Movement depends on concentration differences and membrane properties; details come later.",
        },
        {
          heading: "Working with circulation",
          body: "The lungs support gas exchange, while blood transports gases between the lungs and body tissues. This introduction is not a full account of breathing mechanisms or an assessment of a breathing problem.",
        },
      ],
      questions: {
        "respiration-q1": {
          prompt: "What does ventilation mean?",
          options: ["Movement of air into and out of the lungs", "Movement of food through the intestine", "Pumping blood through arteries"],
          explanation: "Ventilation describes air moving into and out of the lungs.",
        },
        "respiration-q2": {
          prompt: "Where does gas exchange between lung air and blood occur?",
          options: ["At alveoli and the surrounding capillaries", "Inside bones", "In the stomach"],
          explanation: "Exchange occurs across the surface between alveoli and blood capillaries.",
        },
        "respiration-q3": {
          prompt: "Which gas moves from blood into alveoli and leaves during exhalation?",
          options: ["Carbon dioxide", "Nitrogen in DNA", "Glucose"],
          explanation: "Carbon dioxide moves into the alveoli and leaves in exhaled air.",
        },
      },
    },
    "digestion-basics": {
      title: "Digestion and Absorption",
      summary: "Follow food from breakdown to the absorption of nutrients.",
      sections: [
        {
          heading: "Mechanical and chemical digestion",
          body: "Digestion includes the mechanical breakdown of food and its chemical conversion into smaller molecules the body can use. Some processes begin in the mouth and continue through the digestive tract with help from different secretions.",
        },
        {
          heading: "Absorption",
          body: "Absorption is the movement of digestion products across the digestive tract wall into blood or lymph, depending on the substance. The small intestine has a major role in absorbing many nutrients, though pathways differ by substance.",
        },
        {
          heading: "Cooperation inside the body",
          body: "The digestive system helps make nutrients available, and the circulatory system distributes them to tissues. This is an introductory map; it should not be used to diagnose symptoms or change a diet or treatment.",
        },
      ],
      questions: {
        "digestion-q1": {
          prompt: "What is chemical digestion?",
          options: ["Breaking food substances into smaller molecules through reactions", "Moving air through the lungs", "Pumping blood through the body"],
          explanation: "Chemical digestion uses reactions to convert food components into smaller molecules.",
        },
        "digestion-q2": {
          prompt: "Which organ plays a major role in absorbing many nutrients?",
          options: ["The small intestine", "The trachea", "The heart"],
          explanation: "The small intestine absorbs many products of digestion.",
        },
        "digestion-q3": {
          prompt: "Which system distributes absorbed nutrients?",
          options: ["The circulatory system", "The respiratory system alone", "The skeletal system alone"],
          explanation: "The circulatory system transports absorbed substances to body tissues.",
        },
      },
    },
    ...doctorPortalEnglishYearLessons,
    ...doctorPortalCourseLessonEnglish,
  } satisfies Record<string, EnglishLesson>,
  ui: {
    pageTitle: "Dr. Hana's medical space",
    pageSubtitle: "Your medical learning journey",
    privateSpace: "Private space",
    navDashboard: "Dashboard",
    navCurriculum: "Medical curriculum",
    navCourseLessons: "Course Lessons",
    navNotes: "Study notes",
    navTests: "Quizzes",
    navProgress: "My progress",
    navLabel: "Medical learning pages",
    dashboardBadge: "Dr. Hana's dashboard",
    dashboardTitle: "Your medical dashboard",
    dashboardDescription: "Your own space for medical courses, study notes, quizzes, and learning progress.",
    dashboardCurriculum: "Browse curriculum",
    completedLessons: "Lessons completed",
    quizAttempts: "Quiz attempts",
    averageScore: "Average score",
    currentProgress: "Current path progress",
    resumeLabel: "Continue where you left off",
    startFirstLesson: "Start your first lesson",
    openCurriculum: "Open the medical curriculum to begin.",
    resumeLesson: "Continue lesson",
    quickReview: "Quick review",
    yourQuizzes: "Your medical quizzes",
    quizOverview: "Choose a lesson to start its quiz. Your result will be saved on the progress page.",
    showQuizzes: "View quizzes",
    notesEyebrow: "Dr. Hana's library",
    notesTitle: "Study notes",
    notesDescription: "Download a lesson for offline review, including its references.",
    downloadNotes: "Download notes",
    downloadLessonAria: "Download notes for",
    testsEyebrow: "Check your understanding",
    testsTitle: "Medical quizzes",
    testsDescription: "Short quizzes are linked to each lesson. Answers and explanations appear after submission.",
    questions: "questions",
    lastScore: "Latest score",
    notAttempted: "Not attempted yet",
    startQuiz: "Start quiz",
    progressEyebrow: "Your learning record",
    progressTitle: "Dr. Hana's progress",
    progressDescription: "A saved summary of completed lessons and quiz results.",
    resultsHistoryTitle: "Medical quiz results history",
    resultsHistoryDescription: "Every submitted and saved attempt, newest first.",
    noSavedResults: "No medical quiz results have been saved yet. Submitted attempts will appear here.",
    attemptLabel: "Attempt",
    scoreLabel: "Score",
    completed: "completed",
    noResults: "No results yet",
    courseBadge: "Human medicine · six-year learning path",
    courseLessonsBadge: "Course lesson · Lesson 02",
    courseLessonsTitle: "Course Lessons",
    courseLessonsDescription: "Lesson 02 of the Biology Pathway: Cell Membrane. Read the simplified guide, then take the full quiz from the lesson handout.",
    downloadCourseFile: "Download lesson file",
    courseProgress: "of lessons completed",
    pathPercent: "of this path",
    progressBarLabel: "Course completion",
    learningMap: "Learning map",
    whereToStart: "Where to start?",
    lessons: "lessons",
    safeSpace: "A safe space to learn",
    takeYourTime: "Start with the basics and take your time. Each lesson builds on the previous one.",
    minutes: "min",
    references: "Further reading",
    license: "License",
    lessonCompleteQuestion: "Have you finished this lesson?",
    progressUpdate: "You can update your progress at any time.",
    markComplete: "Mark as complete",
    undoComplete: "Completed · undo",
    progressSaveError: "Progress was not saved. Please try again.",
    progressSaved: "Your progress has been saved.",
    quizSection: "Check your understanding",
    reviewQuestions: "Quick review questions",
    quizDirections: "Choose an answer for each question, then submit them for grading.",
    answered: "answered",
    result: "Your score",
    previousAttempt: "Previous attempt",
    correctAnswersAfterSubmit: "Correct answers appear after submission.",
    retake: "Try again",
    submitAnswers: "Submit answers",
    grading: "Grading…",
    quizError: "Could not submit your answers. Check your connection and try again.",
    noLessons: "There are no lessons in this path yet.",
    quizSaved: "Your quiz result has been saved.",
    sidebarDoctor: "Dr. Hana",
    disclaimerTitle: "Important note",
    disclaimer: "These materials are for study only. They are not medical care or advice.",
    welcomeEyebrow: "Your private space · a new beginning",
    welcomeTitle: "Welcome, Dr. Hana",
    welcomeDescription: "We are glad you are back. Your space is ready for you to continue your medical journey, step by step and at your own pace.",
    enterPortal: "Enter your space",
    closeWelcome: "Close welcome message",
    switchToArabic: "العربية",
    switchToEnglish: "English",
    switchLanguage: "Change language",
    accessPrivateTitle: "This space is private",
    accessPrivateDescription: "This account does not have permission to open this space.",
    serviceUnavailableTitle: "The space is not ready right now",
    serviceUnavailableDescription: "The learning service is temporarily unavailable. Please try again shortly.",
    portalErrorTitle: "Could not load the learning space",
    portalErrorDescription: "A temporary connection problem occurred. No study content was shown.",
    personalLearning: "Personal learning space",
    retry: "Try again",
    loading: "Loading your medical dashboard…",
  },
} as const;

export function getEnglishLesson(lessonId: string): EnglishLesson | undefined {
  return doctorPortalEnglish.lessons[lessonId as keyof typeof doctorPortalEnglish.lessons];
}

export function getEnglishModule(moduleId: string) {
  return doctorPortalEnglish.modules[moduleId as keyof typeof doctorPortalEnglish.modules];
}
