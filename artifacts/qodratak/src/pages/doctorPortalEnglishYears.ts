import type { EnglishLesson } from "./doctorPortalEnglish";

type EnglishModule = { title: string; description: string };
type QuestionInput = {
  id: string;
  prompt: string;
  options: string[];
  explanation: string;
};

function lesson(
  title: string,
  summary: string,
  sections: { heading: string; body: string }[],
  questions: QuestionInput[],
): EnglishLesson {
  return {
    title,
    summary,
    sections,
    questions: Object.fromEntries(
      questions.map(({ id, ...question }) => [id, question]),
    ),
  };
}

export const doctorPortalEnglishYearModules: Record<string, EnglishModule> = {
  "year-1": {
    title: "Year 1 · Body Structure and Basic Sciences",
    description: "Regional anatomy, tissues, embryology, and introductory biochemistry.",
  },
  "year-2": {
    title: "Year 2 · Physiology and Integrated Systems",
    description: "System regulation and introductory cardiovascular, renal, endocrine, and neural physiology.",
  },
  "year-3": {
    title: "Year 3 · Microbes, Immunity, Disease, and Medicines",
    description: "Foundations of microbiology, immunology, pathology, and pharmacology.",
  },
  "year-4": {
    title: "Year 4 · Assessment Skills and Clinical Sciences",
    description: "Communication, clinical learning, diagnostic literacy, and supervised practice.",
  },
  "year-5": {
    title: "Year 5 · Integrated Clinical Subjects",
    description: "Introductory perspectives on medicine, surgery, child and maternal health, and mental health.",
  },
  "year-6": {
    title: "Year 6 · Integration, Professional Practice, and Research",
    description: "Supervised integrated learning, population health, and research ethics.",
  },
};

export const doctorPortalEnglishYearLessons: Record<string, EnglishLesson> = {
  "gross-anatomy-foundations": lesson(
    "General Anatomy: Regions and Structures",
    "Connect anatomical directions with bones, joints, and muscles before studying body systems.",
    [
      { heading: "From surface to depth", body: "Anatomical description begins with location, side, and plane, then describes relationships: anterior or posterior, superficial or deep, proximal or distal. Regional anatomy studies neighboring structures together. In a limb, bones, joints, muscles, vessels, and nerves belong to one regional map." },
      { heading: "Bones, joints, and muscles", body: "Bones provide support and meet at joints that differ in movement and structure. Tendons connect muscles to bones across joints. Muscle force can create movement or help maintain stability. Do not only memorize a name: record its location, relationships, and general role." },
      { heading: "Reading an atlas", body: "Begin with the overall view, identify anterior and posterior, and trace a structure across more than one view. Compare the drawing with the plane being shown; do not infer a function or diagnosis from one image. This is theoretical study, not examination of a person or clinical practice." },
    ],
    [
      { id: "gross-q1", prompt: "What helps describe the relationship between two structures?", options: ["Anatomical directions and planes", "Page color", "Chapter number alone"], explanation: "Directions and planes provide a consistent framework for describing location." },
      { id: "gross-q2", prompt: "Which structure commonly connects muscle to bone?", options: ["Tendon", "Pleural membrane", "Alveolus"], explanation: "A tendon connects muscle to bone and transmits force." },
      { id: "gross-q3", prompt: "What is a useful first step when reading an anatomy plate?", options: ["Identify the view and directions, then trace structures", "Memorize names without locations", "Treat the drawing as a diagnostic image"], explanation: "Identifying the view and directions prevents confusion when tracing structures." },
    ],
  ),
  "histology-embryology": lesson(
    "Histology and an Introduction to Embryology",
    "Learn how cells organize into tissues and how early embryonic layers contribute to body systems.",
    [
      { heading: "From cells to tissues", body: "Histology describes cell shape, arrangement, and surrounding material under a microscope. Introductory classification includes epithelial tissue covering surfaces, connective tissue supporting and linking, muscle tissue contracting, and nervous tissue communicating. Each category is diverse, so structure is interpreted with location and function." },
      { heading: "Early developmental layers", body: "During early development, major embryonic layers differentiate and contribute to different tissues and organs. Ectoderm, mesoderm, and endoderm are not completed organs; they are early organizational layers that change through complex stages. An introductory description cannot cover variation in timing or normal development." },
      { heading: "Connecting structure and function", body: "When studying a slide, start at low magnification to identify overall organization, then examine cell details. Ask what repeats, where extracellular material appears, and whether a layered or directional pattern is visible. A single teaching slide should not be used to identify a disease or a person's condition." },
    ],
    [
      { id: "histo-q1", prompt: "Which tissue covers surfaces and lines many cavities?", options: ["Epithelial", "Muscle", "Nervous"], explanation: "Epithelial tissue covers body surfaces and lines many cavities." },
      { id: "histo-q2", prompt: "What does histology primarily study?", options: ["Cell and tissue organization", "Planetary motion", "Word structure alone"], explanation: "Histology focuses on the microscopic structure of cells and tissues." },
      { id: "histo-q3", prompt: "How should early embryonic layers be understood?", options: ["As early organizational layers that differentiate over time", "As completed organs when they first appear", "As types of blood cells"], explanation: "Embryonic layers contribute to later differentiation; they are not completed organs." },
    ],
  ),
  "biochemistry-metabolism": lesson(
    "Biochemistry and Metabolism",
    "Meet biomolecules, enzymes, and pathways that move matter and energy inside cells.",
    [
      { heading: "Biological molecules", body: "Important biological molecules include carbohydrates, lipids, proteins, and nucleic acids. They differ in building blocks, properties, and roles, and interact with water and ions in cells. This is an introductory map; it does not mean each molecule has only one function." },
      { heading: "Enzymes and pathways", body: "Enzymes are proteins or other biological molecules that speed particular reactions without being consumed in the same way as reactants. Reactions connect into pathways, where one product can be used in a later step. Factors affecting reaction rates are studied in context rather than as isolated names." },
      { heading: "Energy and integration", body: "Cells transfer usable energy through molecules such as ATP, linking building and breakdown pathways to cellular needs. Patterns vary among tissues and conditions. An introduction to metabolism cannot establish a health condition or guide use of a supplement or medicine." },
    ],
    [
      { id: "biochem-q1", prompt: "What is a key role of an enzyme in a reaction?", options: ["It speeds a particular reaction", "It becomes a new organ", "It stores all energy long-term"], explanation: "An enzyme speeds a particular biological reaction." },
      { id: "biochem-q2", prompt: "How are steps in a biological pathway connected?", options: ["A product from one step may become input for another", "Every step is always independent", "Steps never exchange materials"], explanation: "Many reactions are arranged so the product of one step feeds a later step." },
      { id: "biochem-q3", prompt: "What is a useful introductory description of ATP?", options: ["A carrier of usable energy in cells", "A fixed store of all body energy", "A tissue type"], explanation: "ATP helps transfer energy to cellular processes that require it." },
    ],
  ),
  "cardiovascular-physiology": lesson(
    "Cardiovascular Physiology",
    "Trace blood flow through chambers and vessels, and connect pressure and flow with physiological regulation.",
    [
      { heading: "The pump and two circuits", body: "The heart receives and pumps blood through two connected routes: a pulmonary route through the lungs and a systemic route through body tissues. Valves help direct flow, and the chambers work in a coordinated sequence. The teaching diagram shows the general direction, not detailed anatomy." },
      { heading: "Flow and pressure", body: "Blood flow is influenced by pressure differences and vascular resistance; vessel diameter and blood and tissue properties also matter. Capillaries permit exchange with tissues. These are general principles; measurements and reference values depend on age, context, and measurement methods." },
      { heading: "Neural and hormonal regulation", body: "Neural, hormonal, and local mechanisms contribute to changes in the heart and vessels as the body's needs vary. No element acts alone. This introduction should not be used to interpret palpitations, pain, or to make a treatment decision." },
    ],
    [
      { id: "cardphys-q1", prompt: "Which route passes through the lungs?", options: ["Pulmonary circulation", "Portal circulation only", "A neural pathway"], explanation: "Pulmonary circulation carries blood between the heart and lungs." },
      { id: "cardphys-q2", prompt: "What usually helps drive blood flow?", options: ["A pressure difference", "Vessel color", "The order of chamber names"], explanation: "Pressure differences drive flow, while resistance affects movement." },
      { id: "cardphys-q3", prompt: "Why is one measurement insufficient to interpret a person's condition?", options: ["Context, age, and method affect measurements", "Measurements never change", "Vessels are not regulated"], explanation: "Interpretation requires professional context and suitable references." },
    ],
  ),
  "renal-endocrine-physiology": lesson(
    "Renal and Endocrine Physiology",
    "Understand filtration, reabsorption, and hormonal signals in regulation of the internal environment.",
    [
      { heading: "The kidney's functional unit", body: "The kidney contains microscopic units called nephrons. Fluid movement begins with filtration and then changes as substances are reabsorbed or secreted. Water and ions move differently across tubular regions through regulated mechanisms; filtration does not mean every substance passes the same way." },
      { heading: "Hormonal integration", body: "Hormones act as signals reaching cells with suitable receptors. They contribute to regulation of water, salts, energy, and growth. Responses involve more than one organ and can vary by age and condition, so an educational description cannot identify a disorder." },
      { heading: "A regulatory loop", body: "To analyze a physiological example, identify the regulated variable, the sensor or signal, the responding organ, and the expected direction of change. Systems are studied together. Interpreting tests or symptoms belongs to qualified professionals." },
    ],
    [
      { id: "renal-q1", prompt: "What is a nephron?", options: ["A microscopic functional unit in the kidney", "A type of joint", "A skin layer"], explanation: "The nephron is a basic unit that contributes to urine formation and fluid regulation." },
      { id: "renal-q2", prompt: "What does reabsorption mean in a nephron?", options: ["Movement of substances from tubular fluid back to blood", "Movement of air into the lung", "Formation of bone tissue"], explanation: "Some substances move from the tubular fluid back into the circulation." },
      { id: "renal-q3", prompt: "How do hormones reach target cells?", options: ["They bind suitable receptors", "They turn into bone", "They affect every cell identically"], explanation: "Hormonal responses depend on suitable receptors in target cells." },
    ],
  ),
  "neuroscience-foundations": lesson(
    "Foundations of Neuroscience",
    "Meet neurons, synaptic communication, and major divisions of the nervous system.",
    [
      { heading: "The neuron and its signal", body: "A neuron includes a cell body, branches that receive information, and an axon that carries signals. Electrical signaling depends on regulated changes across the membrane; the message can then pass to another cell at a chemical or electrical synapse. Details differ by cell and pathway." },
      { heading: "Central and peripheral systems", body: "The central nervous system includes the brain and spinal cord. Peripheral nerves connect these structures with body organs. The peripheral system can be described as voluntary and autonomic pathways; autonomic divisions have varied, integrated effects." },
      { heading: "Networks, not isolated wires", body: "Neural function emerges from communicating networks that can change with experience and state. A pathway diagram supports learning, but does not explain a behavior, symptom, or disease on its own. Neurological assessment requires training and clinical supervision." },
    ],
    [
      { id: "neuro-q1", prompt: "Which part carries a signal away from a neuron's cell body?", options: ["Axon", "Alveolus", "Tendon"], explanation: "The axon carries signals toward the cell's endings." },
      { id: "neuro-q2", prompt: "Which structures form the central nervous system?", options: ["Brain and spinal cord", "Heart and lungs", "Liver and kidney"], explanation: "The central nervous system consists of the brain and spinal cord." },
      { id: "neuro-q3", prompt: "Where can messages pass between two neurons?", options: ["At a synapse", "At a joint", "At a heart valve"], explanation: "A synapse is a functional connection where messages pass between cells." },
    ],
  ),
  "microbiology-immunology": lesson(
    "Introduction to Microbiology and Immunity",
    "Distinguish broad groups of microorganisms and map innate and adaptive immunity.",
    [
      { heading: "What do we study?", body: "Microbiology includes diverse microscopic organisms and agents. Bacteria are prokaryotic cells, fungi are eukaryotes, and viruses require a host cell to reproduce. These groups differ in structure and life cycle; a group name alone does not determine treatment." },
      { heading: "Innate and adaptive immunity", body: "Innate immunity provides rapid, general responses, while adaptive immunity involves more specific recognition and immune memory. Many cells and molecules coordinate the two pathways; barriers, tissues, and organs also contribute." },
      { heading: "Safety and understanding infection", body: "Exposure, route of transmission, and host characteristics can influence how microorganisms spread. Infection study should use reliable sources and approved precautions in training settings. This lesson does not diagnose or prescribe, and it does not authorize tests or procedures outside supervision." },
    ],
    [
      { id: "micro-q1", prompt: "What is one basic difference between a virus and a bacterium?", options: ["A virus needs a host cell to reproduce", "Both are the same type of cell", "Bacteria have no genetic material"], explanation: "Viruses do not reproduce independently in the same way bacterial cells can." },
      { id: "micro-q2", prompt: "Which description best fits innate immunity?", options: ["A rapid, general response", "Only specific immune memory", "Production of thyroid hormones"], explanation: "Innate immunity provides early, general responses and integrates with adaptive immunity." },
      { id: "micro-q3", prompt: "Does the microorganism's name alone determine treatment?", options: ["No; assessment, evidence, and supervision are needed", "Yes, always", "Yes, without additional information"], explanation: "This is educational content; treatment decisions require full professional context." },
    ],
  ),
  "pathology-principles": lesson(
    "Principles of Pathology",
    "Learn how pathology studies cellular and tissue changes without diagnosing an individual.",
    [
      { heading: "Cellular responses to stress", body: "Cells may adapt to environmental changes and can be injured when a stress exceeds their capacity. Effects depend on the agent, duration, and tissue characteristics. Pathology describes change at molecular, cellular, tissue, and organ levels." },
      { heading: "Inflammation and repair", body: "Inflammation is an organized response involving vessels, cells, and molecules in response to injury or a cause. Repair can follow or occur alongside it, and the outcome varies by tissue and context. One microscopic feature alone does not determine cause or outcome." },
      { heading: "From description to inference", body: "Learning begins with an objective description, comparison with reliable references, and integration with clinical information under supervision. Teaching images simplify reality and are not diagnostic specimens. Do not infer a disease or treatment from a drawing or general paragraph." },
    ],
    [
      { id: "path-q1", prompt: "What is a sound starting point for describing a tissue slide?", options: ["Objective description of structure", "Naming a disease immediately", "Choosing treatment before reading"], explanation: "Objective description comes before inference and helps limit bias." },
      { id: "path-q2", prompt: "Can one microscopic feature determine disease outcome?", options: ["No; context and integrated evidence matter", "Yes, always", "Yes, if the drawing is colorful"], explanation: "Interpretation depends on patterns, context, and professional assessment." },
      { id: "path-q3", prompt: "What is cellular adaptation?", options: ["A structural or functional response to environmental change", "The end of all cellular activity", "Creation of a new body system"], explanation: "A cell may adjust structure or activity in response to certain conditions." },
    ],
  ),
  "pharmacology-foundations": lesson(
    "Foundations of Pharmacology",
    "Distinguish what the body does to a medicine from what the medicine does, and learn safety principles.",
    [
      { heading: "Pharmacokinetics and pharmacodynamics", body: "Pharmacokinetics studies how the body handles a substance through absorption, distribution, metabolism, and excretion. Pharmacodynamics studies its effects at biological targets and how those effects relate to response. Neither can be reduced to one universal dose rule." },
      { heading: "Receptors and response", body: "A medicine may bind to a receptor, enzyme, or another target and change a biological pathway. Results depend on concentration, selectivity, tissues, and person-specific factors; unwanted effects and interactions can also occur." },
      { heading: "Safety and responsibility", body: "Professional practice requires a current reference, verification of identity and context, and documentation within the professional's authority and supervision. This lesson includes no doses or use recommendations and must not be applied to a real person or medicine." },
    ],
    [
      { id: "pharm-q1", prompt: "What does pharmacokinetics study?", options: ["What the body does to a substance", "The history of bones", "Epithelial tissue shape only"], explanation: "Pharmacokinetics follows absorption, distribution, metabolism, and excretion." },
      { id: "pharm-q2", prompt: "What does pharmacodynamics study?", options: ["A substance's effects on biological targets", "Hospital room layout", "Anatomical planes"], explanation: "Pharmacodynamics studies medicine effects and their relationship to targets and response." },
      { id: "pharm-q3", prompt: "Does this lesson provide doses for use?", options: ["No; dosing requires updated references and supervision", "Yes, for everyone", "Yes, if the term is memorized"], explanation: "This is general educational content, not an individual medication recommendation." },
    ],
  ),
  "clinical-assessment-foundations": lesson(
    "Introduction to Clinical Assessment and Communication",
    "Learn the structure of professional communication, privacy, and evidence-aware observation.",
    [
      { heading: "Communication before information", body: "A professional interaction begins by explaining one's role, obtaining appropriate consent, and listening without interruption or assumption. Clear open questions help understand a person's account; information can then be organized in time order and neutral language." },
      { heading: "Observation and documentation", body: "A learner records what was seen or heard and distinguishes reported information from observation. Documentation protects privacy, uses terms consistently, and avoids unsupported inferences. Practical examination skills are learned only in an approved program under direct supervision." },
      { heading: "Boundaries and teamwork", body: "Clinical assessment is not an automatic checklist or a self-test for patients. A supervisor sets the learner's scope; support is sought when knowledge or authority ends, and decisions belong to the responsible team. This lesson does not teach examination of or diagnosis for a person." },
    ],
    [
      { id: "assess-q1", prompt: "What supports a fair professional interview?", options: ["Listening, consent, and avoiding assumptions", "Interrupting and deciding answers in advance", "Sharing private details"], explanation: "Respectful communication, consent, and privacy are core principles." },
      { id: "assess-q2", prompt: "How does good documentation distinguish information?", options: ["It separates observation from inference", "It mixes quotation with opinion", "It removes the source"], explanation: "Separating what was observed from what was inferred makes records clearer." },
      { id: "assess-q3", prompt: "Where should practical examination skills be learned?", options: ["In an approved course with direct supervision", "On anyone without consent", "From text alone"], explanation: "Text does not replace supervised clinical training and consent." },
    ],
  ),
  "diagnostics-imaging-literacy": lesson(
    "Literacy in Laboratory Tests and Medical Imaging",
    "Understand the question a test answers and the limits of measurements and images.",
    [
      { heading: "A test measures something specific", body: "Each laboratory test measures a variable or set of variables using a specific method and conditions. Reference intervals vary by laboratory, population, and specimen; pre-analytical factors may affect results. Responsible reading therefore considers the report and context." },
      { heading: "An image is not the whole body", body: "Imaging methods use different principles to show selected structures or properties, each with benefits and limitations. Planes and slices help explain the image, but what appears depends on the technique and settings. A teaching diagram cannot diagnose or interpret a real patient's image." },
      { heading: "Integration and verification", body: "Ask what question was intended, what the test measures, and what it cannot show. Verify the source, units, and date, then discuss interpretation with qualified professionals. This lesson teaches critical reading, not medical decision-making." },
    ],
    [
      { id: "diag-q1", prompt: "Why can reference intervals differ between laboratories?", options: ["Methods, populations, and measurement conditions vary", "All laboratories always use one number", "Results are not measured"], explanation: "Methods, reference populations, and specimens can differ." },
      { id: "diag-q2", prompt: "What is a useful first question about a test?", options: ["What does it measure, and what are its limits?", "What color is the device?", "How many images are in the book?"], explanation: "Understanding the test question and limits comes before interpreting a result." },
      { id: "diag-q3", prompt: "Can a teaching drawing interpret a patient's image?", options: ["No; a real image needs professional context and review", "Yes, always", "Yes, if its resolution is high"], explanation: "A teaching diagram does not replace specialist review and clinical context." },
    ],
  ),
  "medicine-surgery-framework": lesson(
    "A Map of Medicine, Surgery, and Specialties",
    "Connect basic science with internal medicine, surgery, pediatrics, women's health, and mental health.",
    [
      { heading: "Internal medicine and integrated systems", body: "Internal medicine courses combine knowledge of body systems in multifactorial problems and train students to organize information, review evidence, and work in teams. Specialties focus on organs and age groups, but no specialty is simply a list of symptoms." },
      { heading: "Surgery and team-based care", body: "Students study surgical principles, patient safety, professional roles, and planning within multidisciplinary teams. The curriculum includes preparation, perioperative care, and follow-up; procedural training is only part of a formal supervised program. This lesson gives no operative steps." },
      { heading: "Age and context-specific specialties", body: "Pediatrics, obstetrics and gynecology, psychiatry, and family medicine vary by life stage and social context. Communication, privacy, consent, and teamwork remain common foundations. Consult university and national curricula for their approved subject sequence." },
    ],
    [
      { id: "framework-q1", prompt: "How do clinical subjects work across specialties?", options: ["They integrate science in a broader team and context", "They isolate systems completely", "They replace foundational knowledge"], explanation: "Care and training integrate knowledge and communication across specialties." },
      { id: "framework-q2", prompt: "Where are procedural skills learned?", options: ["In formal supervised training", "From a diagram alone", "By trying them on others"], explanation: "Practical skills require an approved program, consent, and supervision." },
      { id: "framework-q3", prompt: "Is the order of courses identical at every university?", options: ["No; it varies by program and country", "Yes, always", "There are no clinical courses"], explanation: "This is a general map; universities set their own plans and outcomes." },
    ],
  ),
  "internal-medicine-systems": lesson(
    "Internal Medicine Through Body Systems",
    "Organize internal medicine learning from body mechanisms to clinical evidence.",
    [
      { heading: "Organize topics by system", body: "Internal medicine can be organized around systems such as cardiovascular, respiratory, renal, endocrine, digestive, neurological, and blood. Each includes anatomy, function, mechanisms of disease, and reference tests. A curriculum connects these topics instead of treating them as isolated lists." },
      { heading: "From mechanism to evidence", body: "Pathology explains changes in cells and tissues, while tests provide specific observations with limits. Students learn to compare hypotheses with evidence and identify what remains unknown rather than selecting an explanation from one fact. This is an academic skill, not a diagnostic tool." },
      { heading: "Professional integration", body: "Internal medicine connects with specialties, primary care, imaging, laboratories, pharmacy, and nursing. Students learn within their role and under institutional supervision. Care decisions belong to authorized professionals using current local protocols." },
    ],
    [
      { id: "im-q1", prompt: "What is useful about organizing internal medicine by systems?", options: ["It links anatomy, function, disease mechanisms, and tests", "It removes references", "It selects treatment from a system name"], explanation: "System organization builds educational links but does not replace professional assessment." },
      { id: "im-q2", prompt: "What role does a test play in clinical learning?", options: ["It is specific evidence with context and limits", "It answers every question", "It replaces communication"], explanation: "Each test addresses a question within the limits of its method and context." },
      { id: "im-q3", prompt: "Who makes care decisions?", options: ["Qualified teams under applicable rules", "A general lesson alone", "An anonymous post"], explanation: "This course is educational and does not grant authority to make treatment decisions." },
    ],
  ),
  "pediatrics-obstetrics": lesson(
    "Pediatrics and Maternal and Women's Health",
    "Explore growth, reproductive stages, and the importance of age- and context-appropriate care.",
    [
      { heading: "Growth across life stages", body: "Body structure and function change during childhood and adolescence, and developmental stages and rates vary among people. Students study growth as a multidimensional process involving the body, learning, and environment, using reliable age-specific references rather than casual comparison." },
      { heading: "Reproductive and obstetric foundations", body: "The curriculum covers reproductive anatomy, hormonal cycles, fertilization, and physiological changes during pregnancy and birth, while distinguishing foundational science from clinical care. Individual circumstances differ and practice requires training, supervision, privacy, and consent." },
      { heading: "Respectful learning and care", body: "Studying child, maternal, and women's health requires age-appropriate communication, respect for the person and family, and protection of sensitive information. This content is for learning only; it does not provide advice about pregnancy, birth, or care of a particular child." },
    ],
    [
      { id: "pedob-q1", prompt: "How should child growth be understood?", options: ["As a path shaped by age, individual variation, and context", "As one number for everyone", "As a topic that never changes"], explanation: "Growth requires age-appropriate references and attention to individual variation." },
      { id: "pedob-q2", prompt: "What distinguishes theory from pregnancy care?", options: ["Care needs qualified professionals, training, and context", "Theory is always sufficient", "All cases are identical"], explanation: "This lesson is not individual care; practice requires qualification and supervision." },
      { id: "pedob-q3", prompt: "What is important when studying child and family health?", options: ["Privacy and age-appropriate communication", "Ignoring consent", "Sharing personal information"], explanation: "Privacy and respect are central to responsible learning and care." },
    ],
  ),
  "mental-health-community-care": lesson(
    "Mental Health, Family Medicine, and Community",
    "Connect biological, psychological, and social factors with communication and professional support.",
    [
      { heading: "Mental health in context", body: "Mental health is influenced by biological, psychological, and social factors, and needs vary across life stages and circumstances. A biopsychosocial perspective broadens inquiry and avoids stigma or reducing a person's experience to one trait." },
      { heading: "Family medicine and continuity", body: "Family medicine emphasizes continuity, long-term relationships, understanding people within families and communities, and coordination across specialties. Public health also examines environmental, work, education, and access factors, not only individual behavior." },
      { heading: "Communication and referral", body: "Students learn respectful language, listening, professional boundaries, and privacy. Needs for assessment or support should be discussed with qualified professionals. This lesson does not diagnose a mental health condition or provide a treatment plan; it does not ask learners to disclose personal information." },
    ],
    [
      { id: "mental-q1", prompt: "What does a biopsychosocial perspective include?", options: ["Multiple interacting factors", "Biological factors alone", "Social factors alone"], explanation: "The perspective combines several dimensions that influence health." },
      { id: "mental-q2", prompt: "What is one role of family medicine?", options: ["Continuity and coordination in a person's context", "Removing all other specialties", "Self-treatment from a lesson"], explanation: "Family medicine emphasizes continuity, coordination, and context." },
      { id: "mental-q3", prompt: "What is the limit of this lesson?", options: ["General learning without individual diagnosis or treatment", "Diagnosing the reader", "Prescribing psychiatric medicine"], explanation: "This is educational content, not health care." },
    ],
  ),
  "emergency-integrated-care": lesson(
    "Clinical Integration and Safety in Emergency Settings",
    "Understand team roles, communication safety, and organization in acute settings without procedural instruction.",
    [
      { heading: "A multidisciplinary setting", body: "Acute settings require coordination among team members with different roles, clear documentation, and structured information exchange. Students learn how institutional supervision and escalation systems work, not how to perform a medical intervention independently." },
      { heading: "Safety and communication", body: "Checklists, closed-loop communication, and structured handovers can support teamwork and reduce misunderstanding. Protocols must be current, local, and practiced within each person's scope." },
      { heading: "Scope of this material", body: "This lesson does not include resuscitation steps, medication instructions, or injury-response procedures. In a real emergency, contact local emergency services and follow qualified professionals' directions." },
    ],
    [
      { id: "emerg-q1", prompt: "What supports safety in a team?", options: ["Structured information exchange and clear roles", "Hiding changes", "Acting outside one's scope"], explanation: "Clear communication and roles support coordination." },
      { id: "emerg-q2", prompt: "Where should learners study practical protocols?", options: ["In current formal training under supervision", "From a general diagram alone", "By experimenting on a patient"], explanation: "Practical training must be institutional and supervised." },
      { id: "emerg-q3", prompt: "What should someone do in a real emergency?", options: ["Contact local emergency services", "Rely on this lesson", "Wait for a diagnosis from a drawing"], explanation: "This material does not replace emergency services or direct assessment." },
    ],
  ),
  "public-health-epidemiology": lesson(
    "Public Health and Epidemiology",
    "Describe health patterns across populations, compare groups, and understand limits of inference.",
    [
      { heading: "The population question", body: "Epidemiology studies the distribution of health events and associated factors in defined groups, using clear populations, definitions, and periods. A population question differs from evaluating an individual, and association alone does not establish causation." },
      { heading: "Measures and study designs", body: "Measures such as incidence and prevalence describe different aspects of a health event and require a denominator, period, and consistent case definition. Study designs compare groups in different ways and have biases and limitations that should be stated." },
      { heading: "Prevention and equity", body: "Public health considers prevention, social and environmental conditions, and access to services. Interpret numbers alongside data quality and context; do not use them to stigmatize a group or make an individual health decision." },
    ],
    [
      { id: "epi-q1", prompt: "What does epidemiology often study?", options: ["Distribution of health events and related factors among populations", "Treatment of one person from an image", "One joint's structure only"], explanation: "Epidemiology describes patterns in groups and studies associated factors." },
      { id: "epi-q2", prompt: "Does association alone prove causation?", options: ["No", "Yes, always", "Yes, when the number is small"], explanation: "Causal inference needs an appropriate design, evidence, and analysis of other factors." },
      { id: "epi-q3", prompt: "What should be considered when reading a population measure?", options: ["Definition, denominator, period, and data quality", "Title alone", "Chart color"], explanation: "Population, time, definition, and data quality are essential to interpretation." },
    ],
  ),
  "clinical-research-ethics": lesson(
    "Medical Research and Professional Ethics",
    "Build a clear research question, distinguish evidence types, and learn principles of privacy and consent.",
    [
      { heading: "From question to method", body: "Research begins with a defined question describing the population, topic, and outcome to understand. Researchers choose an appropriate design and specify what they will measure and how they will analyze it. Conclusions should reflect sample and method limits rather than exceed the evidence." },
      { heading: "Evidence and integrity", body: "Strength of inference varies with design, implementation, and replication; findings are assessed for bias and conflicts of interest. Transparent reporting of methods, results, and limitations is part of scientific integrity. An unexpected finding is not automatically an error." },
      { heading: "Ethics and privacy", body: "Research protects participants through informed consent, appropriate ethics review, harm reduction, and data protection. Do not collect personal information through this lesson; examples do not replace formal approval or consent." },
    ],
    [
      { id: "research-q1", prompt: "What makes a research question clearer?", options: ["Defining the population, topic, and outcome", "Using only broad wording", "Choosing an outcome after seeing data"], explanation: "Clear definitions help select appropriate methods and measurements." },
      { id: "research-q2", prompt: "How should a research result be reported responsibly?", options: ["With methods, limitations, and possible bias", "Without describing the sample", "As an absolute fact in all cases"], explanation: "Conclusions should fit the study design and its limitations." },
      { id: "research-q3", prompt: "What helps protect research participants?", options: ["Consent, ethics review, and data protection", "Collecting data without permission", "Publishing identities"], explanation: "Consent, review, and privacy are basic research safeguards." },
    ],
  ),
};

export function getEnglishYearModule(moduleId: string) {
  return doctorPortalEnglishYearModules[moduleId];
}

export function getEnglishYearLesson(lessonId: string) {
  return doctorPortalEnglishYearLessons[lessonId];
}
