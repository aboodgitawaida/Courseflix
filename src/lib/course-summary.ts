import type { Course } from "@/lib/courses";

const MAX_LENGTH = 150;

// "Students will explore …" only reads properly in front of a topic ("archaeological
// theory"), not a sentence of its own ("this course gives students skills").
const STARTS_A_SENTENCE =
  /^(?:this|these|those|students?|we|it|in|on|at|by|through|as|an? (?:course|seminar|survey of)|what|how|why|if|when|while|building|drawing|designed|participants?|topics?)\b/i;
const HAS_A_VERB =
  /\b(?:is|are|was|were|has|have|will|can|may|gives?|provides?|offers?|covers?|considers?|deals?|focus(?:es)?|teaches|builds?|addresses|presents?|examines?|explores?|introduces?|surveys?|investigates?|discusses|includes?|develops?|aims?|seeks?|allows?|requires?|uses|begins|prepares?)\b/i;

/** One short, complete line about what a course covers, for the Study Eagle. */
export function makeCourseSummary(course: Pick<Course, "title">, rawDescription: string) {
  const cutOff = /(?:\.\.\.|…)\s*$/.test(rawDescription);
  const description = rawDescription
    .replace(/\s+/g, " ")
    .replace(/\s*(?:\.\.\.|…)\s*$/, "")
    .replace(/^\([^)]*\)\s*/i, "")
    .trim();
  const sentences = description.split(/(?<=[.!?])\s+/);
  const lead = sentences[0] ?? description;
  const cleanedLead = lead
    .replace(
      /^this course (?:will )?(?:introduces?|explores?|examines?|surveys?)\s+(?:students to\s+)?/i,
      "",
    )
    .replace(/^(?:an?|the)\s+introduction to\s+/i, "")
    .replace(/^topics include\s+/i, "")
    .replace(/^this is\s+/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  if (!cleanedLead) return "Course details are available on the course page.";

  const topic = course.title
    .replace(/^(?:an?|the)\s+/i, "")
    .replace(/^introduction to\s+/i, "")
    .replace(/^topics in\s+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?]+$/, "");
  // Titles keep their capitals: "Functional French", not "functional french".
  const topicSummary = /^(?:how|what|why)\b/i.test(topic)
    ? `students will explore “${topic}”`
    : `students will explore ${topic}`;

  const complete = !(cutOff && sentences.length === 1) && !/…|\.\.\./.test(lead);
  const genericLead =
    /^anthropology is the global and holistic study of human biology and behaviour/i.test(lead);
  if (genericLead) {
    return `${topicSummary}, including human biology, behaviour, and the study of human societies.`;
  }
  // Use a complete thought only. A shorter title-based sentence is more useful
  // than cutting a catalogue sentence off mid-idea.
  if (complete && cleanedLead.length <= MAX_LENGTH) return `${lowercaseFirst(cleanedLead)}.`;

  const focus = cleanedLead
    .split(/[,;:]/)[0]!
    .replace(/^(?:the elements of|the study of)\s+/i, "")
    .trim();
  const focused = `students will explore ${lowercaseFirst(focus)}`;
  const isTopic = !STARTS_A_SENTENCE.test(focus) && !HAS_A_VERB.test(focus);
  return `${isTopic && focused.length <= MAX_LENGTH ? focused : topicSummary}.`;
}

/** Lowercases a leading word, but leaves acronyms and names like "DNA" or "R" alone. */
function lowercaseFirst(value: string) {
  return /^[A-Z][a-z]/.test(value) ? value.charAt(0).toLowerCase() + value.slice(1) : value;
}
