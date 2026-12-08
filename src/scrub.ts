// Detects and removes things that must never leave the device: emails, phone numbers,
// URLs, local file paths, record ids. Extracts use redact(); the share step uses findLeaks() to block.

const PATTERNS: [string, RegExp][] = [
  ["email address", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ["URL", /\b(?:https?:\/\/|www\.)[^\s)>\]"']+/gi],
  ["file path", /(?:~|\/Users|\/home|\/private|\/var|\/tmp|\/opt|\/etc)\/[^\s"'`)]+|[A-Za-z]:\\[^\s"'`]+/g],
  ["record id", /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b|\b[0-9a-f]{24,}\b|\b(?:h-\d{4}-\d{2}-\d{2}T[\w-]+|x\d+:\S+)\b|\bref=\S+|\b[a-z]+_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi],
  ["phone number", /(?<![\w.])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g],
];

export interface Leak { kind: string; match: string }

export function findLeaks(text: string): Leak[] {
  const out: Leak[] = [];
  for (const [kind, re] of PATTERNS) for (const m of text.matchAll(re)) out.push({ kind, match: m[0] });
  return out;
}

export function redact(text: string): string {
  let t = text;
  for (const [kind, re] of PATTERNS) t = t.replace(re, `[${kind}]`);
  return t;
}

// ---- sensitive topics (intent-digest spec) ----

const SENSITIVE: [string, RegExp][] = [
  ["health", /\b(doctor|medical|diagnos\w*|therap\w*|prescription|symptom\w*|hospital|surgery|medication|clinic|illness|injur\w*|mental health|anxiety|depress\w*|pregnan\w*|dentist|MRI|biopsy)\b/i],
  ["finances", /\b(salary|bank account|loan|mortgage|taxes?|debt|payroll|net worth|credit card|bankrupt\w*|401k|IRA|invoice|owe[sd]?)\b/i],
  ["legal", /\b(lawyer|attorney|lawsuit|litigation|court|subpoena|legal (?:issue|matter|advice)|custody|settlement)\b/i],
  ["relationships", /\b(divorce|dating|breakup|break up|girlfriend|boyfriend|my (?:wife|husband|partner|ex)|marriage|affair)\b/i],
  ["confidential work", /\b(confidential|NDA|internal only|proprietary|do not share|under embargo|not public yet)\b/i],
];

/** People-ish verbs followed by a capitalized name, or an @handle. Checked on extract text only. */
const PERSON = /\b(?:with|told|asked|met|emailed|called|texted|messaged|cc|introduce[sd]?|intro to|meeting with|call with|chat with|lunch with|dinner with)\s+([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?\b|(?<![\w.])@[A-Za-z][\w]{2,}/g;
const NOT_PEOPLE = new Set(["Claude", "Codex", "Cursor", "Github", "GitHub", "Google", "Gmail", "Slack", "Notion", "Vercel", "Supabase",
  "Python", "Bun", "Node", "React", "Tauri", "Docker", "Pacific", "Eastern", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday",
  "Saturday", "Sunday", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November",
  "December", "Youtube", "YouTube", "Chrome", "Safari", "Granola", "Spek", "The", "This", "That", "OpenSpec", "Fractal", "Edge", "Boston"]);

export function namesPeople(text: string): boolean {
  for (const m of text.matchAll(PERSON)) if (!m[1] || !NOT_PEOPLE.has(m[1])) return true;
  return false;
}

/** Returns the sensitive categories a text touches, or [] if none. */
export function sensitiveTopics(text: string, extractText = text): string[] {
  const t = SENSITIVE.filter(([, re]) => re.test(text)).map(([k]) => k);
  if (namesPeople(extractText)) t.push("named people");
  return t;
}
