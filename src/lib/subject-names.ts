/** Lower case, no accents or punctuation, single spaces: how typed text is compared. */
export const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9.]+/g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** What students call a subject. The longest name wins, so "computer science" isn't "science". */
const SUBJECT_NAMES: Record<string, string[]> = {
  "anthropology|anthro": ["ANT"],
  arabic: ["ARA"],
  "astronomy|astro|space": ["AST"],
  "biology|bio": ["BIO"],
  "ccit|comms|communications|communication|media studies|media": ["CCT"],
  "chinese|mandarin": ["CHI"],
  "chemistry|chem": ["CHM"],
  "cinema studies|cinema|film studies|film|films|movies|movie": ["CIN"],
  "classical civilization|classics": ["CLA"],
  "computer science|computer sci|comp science|comp sci|compsci|cs|coding|programming": ["CSC"],
  "drama|theatre|theater|acting": ["DRE", "DRS"],
  diaspora: ["DTS"],
  "economics|econ": ["ECO"],
  "education studies|education|teaching": ["EDS"],
  "english literature|english lit|english": ["ENG"],
  "environmental science|environmental studies|environment|environmental|enviro": ["ENV"],
  "earth science|geology": ["ERS"],
  "art history": ["FAH"],
  "studio art|art and design|drawing": ["FAS"],
  french: ["FRE", "FSL"],
  "forensic science|forensics|forensic|csi": ["FSC"],
  german: ["GER"],
  "geography|geo": ["GGR"],
  hindi: ["HIN"],
  history: ["HIS"],
  italian: ["ITA"],
  latin: ["LAT"],
  "linguistics|ling": ["LIN"],
  "mathematics|maths|math": ["MAT"],
  "business|management|commerce|mgmt": ["MGM", "MGT"],
  "philosophy|philo|phil": ["PHL"],
  "physics|phys": ["PHY"],
  "political science|poli sci|polisci|politics|poli": ["POL"],
  "persian|farsi": ["PRS"],
  "psychology|psyc|psych": ["PSY"],
  "religious studies|religion|religions": ["RLG"],
  "sociology|socio|soci": ["SOC"],
  spanish: ["SPA"],
  "statistics|stats|stat": ["STA"],
  "visual culture": ["VCC"],
  "gender studies|women studies|womens studies|women and gender": ["WGS"],
  "creative writing|professional writing|writing": ["WRI", "ISP"],
};

/** Every name on its own, longest first, so "computer science" is tried before "science". */
export const SUBJECT_PHRASES = Object.entries(SUBJECT_NAMES)
  .flatMap(([names, subjects]) => names.split("|").map((name) => ({ name, subjects })))
  .sort((a, b) => b.name.length - a.name.length);

/** The subjects a typed word means, as soon as it's clear: "stat" and "statistics" are both STA. */
export function subjectsCalled(text: string): string[] {
  if (text.length < 2) return [];
  const exact = SUBJECT_PHRASES.find(({ name }) => name === text);
  if (exact) return exact.subjects;
  if (text.length < 3) return [];
  return [
    ...new Set(
      SUBJECT_PHRASES.filter(({ name }) => name.startsWith(text)).flatMap((s) => s.subjects),
    ),
  ];
}
