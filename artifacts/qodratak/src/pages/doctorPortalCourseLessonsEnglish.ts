import type { EnglishLesson } from "./doctorPortalEnglish";

export const doctorPortalCourseLessonModules = {
  "course-lessons": {
    title: "Course Lessons",
    description: "Numbered lessons, starting with Lesson 02: Cell Membrane.",
  },
};

const questions: EnglishLesson["questions"] = {
  "cellmembrane-mcq-01": {
    prompt: "Which is another name for the cell membrane?",
    options: ["Cytoplasm", "Plasmalemma", "Nucleus", "Ribosome"],
    explanation: "Plasmalemma is another name for the plasma membrane surrounding the cell.",
  },
  "cellmembrane-mcq-02": {
    prompt: "What is the carbohydrate-rich coat on the outer surface called?",
    options: ["Glycocalyx", "Cholesterol", "Cytoskeleton", "Bilayer"],
    explanation: "The glycocalyx is the carbohydrate-rich coat associated with the membrane's outer surface.",
  },
  "cellmembrane-mcq-03": {
    prompt: "How does the trilaminar pattern appear under the electron microscope in the notes?",
    options: ["One layer", "Dark - Light - Dark", "Four light layers", "Dots only"],
    explanation: "The description is two dark layers with a light layer between them.",
  },
  "cellmembrane-mcq-04": {
    prompt: "The phospholipid head is usually:",
    options: ["Hydrophobic", "Non-polar", "Hydrophilic", "Water-avoiding"],
    explanation: "The head is polar and hydrophilic, so it faces watery environments.",
  },
  "cellmembrane-mcq-05": {
    prompt: "The phospholipid tails are:",
    options: ["Hydrophilic", "Hydrophobic", "Polar", "Charged"],
    explanation: "The tails are non-polar and hydrophobic, so they point toward the membrane's interior.",
  },
  "cellmembrane-mcq-06": {
    prompt: "Where is cholesterol mainly located in the membrane?",
    options: ["Between phospholipid tails", "Inside the nucleus", "Only outside the cell", "In ribosomes"],
    explanation: "Cholesterol sits between phospholipid tails and helps regulate membrane properties.",
  },
  "cellmembrane-mcq-07": {
    prompt: "What is an embedded membrane protein called?",
    options: ["Peripheral", "Integral", "Glycolipid", "Glycocalyx"],
    explanation: "An integral protein is embedded in the membrane and may cross the bilayer.",
  },
  "cellmembrane-mcq-08": {
    prompt: "What is a protein loosely attached to the membrane surface called?",
    options: ["Integral", "Peripheral", "Cholesterol", "Phospholipid"],
    explanation: "A peripheral protein is attached to the membrane surface without crossing the bilayer.",
  },
  "cellmembrane-mcq-09": {
    prompt: "What does selective permeability mean?",
    options: ["Everything passes through", "Everything is blocked", "The membrane regulates what passes through", "The membrane has no function"],
    explanation: "The membrane allows some substances through more easily than others.",
  },
  "cellmembrane-mcq-10": {
    prompt: "Channels, carriers, and pumps are involved in:",
    options: ["Transport across the membrane", "DNA synthesis", "Nuclear division", "Ribosome formation"],
    explanation: "These transport proteins help move substances across the cell membrane.",
  },
  "cellmembrane-fill-01": {
    prompt: "The cell membrane is also called the ______ membrane or Plasmalemma.",
    options: ["Plasma", "Cytoplasmic", "Nuclear"],
    explanation: "The alternative name is plasma membrane.",
  },
  "cellmembrane-fill-02": {
    prompt: "The carbohydrate-rich outer coat is the ______.",
    options: ["Glycocalyx", "Cholesterol", "Cytoskeleton"],
    explanation: "The glycocalyx is the carbohydrate-rich coat on the outer surface.",
  },
  "cellmembrane-fill-03": {
    prompt: "The trilaminar pattern is dark, light, and then ______.",
    options: ["Dark", "Light", "Clear"],
    explanation: "The order is dark - light - dark.",
  },
  "cellmembrane-fill-04": {
    prompt: "A phospholipid has a head and two fatty-acid ______.",
    options: ["Tails", "Heads", "Ions"],
    explanation: "A phospholipid has one phosphate-containing head and two fatty-acid tails.",
  },
  "cellmembrane-fill-05": {
    prompt: "The head is ______ (water-attracting), while the tails are ______ (water-avoiding).",
    options: ["Hydrophilic / Hydrophobic", "Hydrophobic / Hydrophilic", "Non-polar / Charged"],
    explanation: "The head is hydrophilic; the tails are hydrophobic.",
  },
  "cellmembrane-fill-06": {
    prompt: "Cholesterol is found between the phospholipid ______.",
    options: ["Tails", "Heads", "Channels"],
    explanation: "Cholesterol is located between phospholipid tails.",
  },
  "cellmembrane-fill-07": {
    prompt: "Proteins embedded in the membrane are called ______ proteins.",
    options: ["Integral", "Peripheral", "Carrier"],
    explanation: "Embedded membrane proteins are called integral proteins.",
  },
  "cellmembrane-fill-08": {
    prompt: "Proteins loosely attached to the surface are called ______ proteins.",
    options: ["Peripheral", "Integral", "Pump"],
    explanation: "Peripheral proteins are attached to the membrane surface.",
  },
  "cellmembrane-fill-09": {
    prompt: "The property that controls what enters and leaves is called ______ permeability.",
    options: ["Selective", "Simple", "Complete"],
    explanation: "The term is selective permeability.",
  },
  "cellmembrane-fill-10": {
    prompt: "Channels, carriers, and pumps help with ______ across the membrane.",
    options: ["Transport", "Transcription", "Division"],
    explanation: "Transport proteins help move selected substances across the membrane.",
  },
  "cellmembrane-review-01": {
    prompt: "Which group contains three names for the cell membrane?",
    options: ["Cell membrane, plasma membrane, Plasmalemma", "Nucleus, cytoplasm, ribosome", "Channel, carrier, pump", "Head, tail, cholesterol"],
    explanation: "The notes list cell membrane, plasma membrane, and plasmalemma.",
  },
  "cellmembrane-review-02": {
    prompt: "What is the electron-microscope layer order in the notes?",
    options: ["Dark - Light - Dark", "Light - Dark - Light", "Dark only", "Four equal layers"],
    explanation: "The notes describe the pattern as Dark - Light - Dark.",
  },
  "cellmembrane-review-03": {
    prompt: "Which part of a phospholipid faces water?",
    options: ["The hydrophilic head", "The hydrophobic tails", "Cholesterol only", "A peripheral protein only"],
    explanation: "The polar hydrophilic heads face the watery spaces inside and outside the cell.",
  },
  "cellmembrane-review-04": {
    prompt: "Where does cholesterol sit according to the notes?",
    options: ["Between phospholipid tails", "Inside the cell nucleus", "Only on the outer cell surface", "Inside a ribosome"],
    explanation: "Cholesterol sits between phospholipid tails.",
  },
  "cellmembrane-review-05": {
    prompt: "What is the basic difference between integral and peripheral proteins?",
    options: ["Integral proteins are embedded; peripheral proteins attach to the surface", "Peripheral proteins always cross the membrane; integral proteins stay outside", "Both are types of carbohydrates", "There is no difference"],
    explanation: "Integral proteins are embedded and may cross the bilayer; peripheral proteins attach at its surface.",
  },
};

export const doctorPortalCourseLessonEnglish: Record<string, EnglishLesson> = {
  "cell-membrane-lesson-02": {
    title: "Cell Membrane",
    summary: "Lesson 02 · A simple guide to the membrane's structure, proteins, functions, and transport.",
    sections: [
      {
        heading: "What is the cell membrane?",
        body: "The cell membrane is the thin boundary around a cell. It separates the inside from the outside. It is also called the plasma membrane or plasmalemma. Think of it as a smart gate: it protects the cell and regulates what enters and leaves. The handout gives an approximate thickness of 7.5–10 nanometers; use the value required by your course and instructor.",
      },
      {
        heading: "How does it look under a microscope?",
        body: "Because the membrane is extremely thin, its details are difficult to distinguish with a light microscope. The handout describes its electron-microscope appearance as three layers: dark, light, dark. A quick memory cue is “dark - light - dark.” The handout mentions Silver (Ag) and PAS stains but does not clearly explain the interpretation of each; confirm their specific use with your instructor.",
      },
      {
        heading: "Phospholipids and the bilayer",
        body: "The membrane is made mainly of lipids, proteins, and carbohydrates. A phospholipid has one head and two tails: the head is polar and hydrophilic, while the tails are non-polar and hydrophobic. Phospholipids form two layers. Their heads face the watery spaces inside and outside the cell; their tails point inward and meet. Remember: heads like water; tails hide from it.",
      },
      {
        heading: "Cholesterol and membrane proteins",
        body: "Cholesterol sits between phospholipid tails and helps regulate membrane flexibility and stability. An integral protein is embedded in the membrane; it may cross both layers and act as a channel or transporter. A peripheral protein attaches to the surface without crossing the bilayer and may provide support or connect with the cytoskeleton. Remember: integral is inserted inside; peripheral is perched at the perimeter.",
      },
      {
        heading: "Selective permeability and transport",
        body: "The membrane is flexible rather than rigid. It allows some substances through more easily than others; this is selective permeability. Ions and many polar molecules do not easily cross the hydrophobic middle. Transport proteins help: a channel provides a pathway, a carrier binds a substance and helps move it, and a pump uses energy to move substances. In short, the membrane protects the cell and regulates exchange.",
      },
    ],
    questions,
  },
};
