// Turns a pasted student list into first name / last name / klass rows,
// whatever shape it comes in: spreadsheet columns in any order (with or
// without a header row), a single "Namn" column ("Alice Andersson",
// "Andersson, Alice", "ANDERSSON Alice"), klass codes anywhere on the line
// or as a heading above a block of names ("Klass SA24"), and extra data such
// as personnummer, e-mail addresses or dates, which is ignored.
//
// It's a best guess. The import page shows the result as an editable
// preview, so anything it gets wrong is fixed there before importing.

export interface ParsedStudent {
  firstName: string;
  lastName: string;
  // "" when the line had no klass and no "Klass …" heading came before it.
  group: string;
  // The original line, shown in the preview to make mistakes easy to spot.
  source: string;
}

export interface ParseResult {
  rows: ParsedStudent[];
  // Lines that didn't look like a student (headings, page numbers, …).
  ignored: string[];
  // How names without other clues were read, decided for the whole paste.
  nameOrder: "first-last" | "last-first";
}

type Field = "first" | "last" | "name" | "klass";

// Header cell → what the column holds. Anything else is ignored.
const HEADER_ALIASES: Record<string, Field> = {
  förnamn: "first",
  fornamn: "first",
  tilltalsnamn: "first",
  "first name": "first",
  firstname: "first",
  efternamn: "last",
  "last name": "last",
  lastname: "last",
  surname: "last",
  namn: "name",
  elev: "name",
  elevnamn: "name",
  "elevens namn": "name",
  "för- och efternamn": "name",
  "efternamn, förnamn": "name",
  name: "name",
  student: "name",
  klass: "klass",
  "klass/grupp": "klass",
  grupp: "klass",
  class: "klass",
  group: "klass",
};

// Words that appear in exported lists but are never part of a name.
const STOPWORDS = new Set([
  "elev",
  "elever",
  "elevlista",
  "klasslista",
  "namnlista",
  "klass",
  "grupp",
  "program",
  "pojke",
  "flicka",
  "man",
  "kvinna",
  "ja",
  "nej",
  "aktiv",
  "inaktiv",
  "sida",
  "av",
  "totalt",
  "antal",
  "utskriven",
  "datum",
  "mentor",
  // Header words, so a header typed with spaces isn't read as a student.
  "förnamn",
  "efternamn",
  "tilltalsnamn",
  "namn",
  "personnummer",
  "e-post",
  "epost",
  "telefon",
]);

// Common endings of Swedish (and Nordic) surnames, used to tell first and
// last name apart when nothing else does. Endings that are also common in
// first names (Carol-in, Alex-ander, Dani-ell) are left out on purpose.
const SURNAME_ENDINGS = [
  "sson",
  "son",
  "sen",
  "berg",
  "ström",
  "strom",
  "qvist",
  "kvist",
  "quist",
  "lund",
  "gren",
  "dahl",
  "dal",
  "holm",
  "blad",
  "stam",
  "stedt",
  "sjö",
  "ling",
  "löf",
  "löv",
  "ek",
  "mark",
  "bäck",
  "hed",
  "hag",
  "sten",
  "vall",
  "wall",
  "ius",
];

const LETTER = "a-zà-öø-ÿA-ZÀ-ÖØ-ÞŠšŽžŁłŃńĆćČčĘęŚśŹźŻż";
const NAME_WORD = new RegExp(`^[${LETTER}][${LETTER}'’.-]*$`);
const KLASS = /^(?=.*\d)(?=.*[a-zåäö])[a-zåäö]{0,5}\d{1,2}[a-zåäö]{0,2}$/i;
const PERSONNUMMER = /^(\d{2})?\d{6}[-+]?\d{4}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NUMBERISH = /^[\d\s\-+/.:()]+$/;

function isKlass(cell: string): boolean {
  return KLASS.test(cell.replace(/\s+/g, ""));
}

function isJunk(cell: string): boolean {
  const c = cell.trim();
  return c === "" || PERSONNUMMER.test(c) || EMAIL.test(c) || NUMBERISH.test(c) || STOPWORDS.has(c.toLowerCase());
}

// A cell made only of name words (allowing a "Last, First" comma).
function isNameCell(cell: string): boolean {
  const words = cell.replace(",", " ").split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((w) => NAME_WORD.test(w) && !STOPWORDS.has(w.toLowerCase()));
}

// 1 if the name looks like a surname: ends in a typical surname ending, or is
// one on its own ("Berg", "Holm", "Ek").
function surnameScore(name: string): number {
  const last = name.toLowerCase().split(/[\s-]+/).pop() ?? "";
  return SURNAME_ENDINGS.some((e) => last.endsWith(e) && (last.length > e.length + 1 || last === e)) ? 1 : 0;
}

function isAllCaps(word: string): boolean {
  return word.length > 1 && word === word.toUpperCase() && word !== word.toLowerCase();
}

// "ANDERSSON" / "andersson" → "Andersson"; "af Klint", "McDonald" untouched.
function tidyCase(name: string): string {
  if (name !== name.toUpperCase() && name !== name.toLowerCase()) return name;
  return name.toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿ])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

function normalizeKlass(cell: string): string {
  return cell.replace(/\s+/g, "").toUpperCase();
}

// A name that still needs first/last decided: either already split by the
// source (two columns, a comma, ALL-CAPS surname), or a single run of words.
type NameParts =
  | { kind: "known"; first: string; last: string }
  | { kind: "pair"; a: string; b: string } // two columns, order unknown
  | { kind: "words"; words: string[] }; // "Alice Maria Andersson", order unknown

function partsFromNameCell(cell: string): NameParts | null {
  const trimmed = cell.trim();
  const comma = trimmed.indexOf(",");
  if (comma > 0) {
    const last = trimmed.slice(0, comma).trim();
    const first = trimmed.slice(comma + 1).trim();
    if (last && first) return { kind: "known", first, last };
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  // "ANDERSSON Alice" / "Alice ANDERSSON": the all-caps words are the surname.
  const caps = words.filter(isAllCaps);
  if (caps.length > 0 && caps.length < words.length) {
    return {
      kind: "known",
      first: words.filter((w) => !isAllCaps(w)).join(" "),
      last: caps.join(" "),
    };
  }
  return { kind: "words", words };
}

function resolveName(parts: NameParts, order: ParseResult["nameOrder"]): { firstName: string; lastName: string } {
  if (parts.kind === "known") return { firstName: parts.first, lastName: parts.last };
  if (parts.kind === "pair") {
    return order === "first-last"
      ? { firstName: parts.a, lastName: parts.b }
      : { firstName: parts.b, lastName: parts.a };
  }
  const { words } = parts;
  if (words.length === 1) return { firstName: words[0], lastName: "" };
  // Double first names are more common than double surnames, so in
  // "first-last" order everything but the last word is the first name.
  return order === "first-last"
    ? { firstName: words.slice(0, -1).join(" "), lastName: words[words.length - 1] }
    : { firstName: words.slice(1).join(" "), lastName: words[0] };
}

// Votes for "the second name is the surname" (+) or "the first is" (−).
function orderVote(parts: NameParts): number {
  if (parts.kind === "pair") return surnameScore(parts.b) - surnameScore(parts.a);
  if (parts.kind === "words" && parts.words.length >= 2) {
    return surnameScore(parts.words[parts.words.length - 1]) - surnameScore(parts.words[0]);
  }
  return 0;
}

function splitCells(line: string, separator: "tab" | "semicolon" | "comma" | "none"): string[] {
  if (separator === "tab") return line.split("\t");
  if (separator === "semicolon") return line.split(";");
  if (separator === "comma") return line.split(",");
  // No column separator: two or more spaces still separate columns (typed by
  // hand), otherwise the line is one cell and its words are sorted out below.
  return line.split(/\s{2,}/);
}

// The separator used by most lines, so a stray comma inside "Andersson, Alice"
// isn't mistaken for a column break.
function detectSeparator(lines: string[]): "tab" | "semicolon" | "comma" | "none" {
  const share = (test: (l: string) => boolean) => lines.filter(test).length / lines.length;
  if (share((l) => l.includes("\t")) >= 0.5) return "tab";
  if (share((l) => l.includes(";")) >= 0.5) return "semicolon";
  if (share((l) => (l.match(/,/g) ?? []).length >= 2) >= 0.5) return "comma";
  return "none";
}

function detectHeader(cells: string[]): (Field | null)[] | null {
  const fields = cells.map((c) => HEADER_ALIASES[c.trim().toLowerCase().replace(/\s+/g, " ")] ?? null);
  const hasName = fields.includes("name") || (fields.includes("first") && fields.includes("last"));
  return hasName ? fields : null;
}

interface LineInfo {
  source: string;
  parts: NameParts | null;
  klass: string;
  // A line with a klass but no name, e.g. "Klass SA24" above a block of names.
  klassHeading: boolean;
}

// One line without a header: find the klass, drop junk, and take the first
// run of name words (as one or two cells) as the name.
function analyzeLine(cells: string[]): Omit<LineInfo, "source"> {
  let klass = "";
  const kept: string[] = [];
  for (const raw of cells) {
    const cell = raw.trim();
    if (!cell) continue;
    if (isKlass(cell)) {
      klass ||= normalizeKlass(cell);
      continue;
    }
    if (isJunk(cell)) continue;
    // A cell can mix name words with a klass or junk ("Alice Andersson SA24
    // 070-123 45 67" pasted from a web page), so look at each word too.
    if (!isNameCell(cell)) {
      const words = cell.split(/\s+/);
      const nameWords: string[] = [];
      let runEnded = false;
      for (const w of words) {
        if (isKlass(w)) {
          klass ||= normalizeKlass(w);
          if (nameWords.length) runEnded = true;
        } else if (!runEnded && isNameCell(w)) {
          nameWords.push(w);
        } else if (nameWords.length) {
          runEnded = true;
        }
      }
      if (nameWords.length) kept.push(nameWords.join(" "));
      continue;
    }
    kept.push(cell);
  }

  const nameCells = kept.filter(isNameCell);
  if (nameCells.length === 0) return { parts: null, klass, klassHeading: klass !== "" };
  const first = nameCells[0];
  // Two single-word cells next to each other: separate first/last columns.
  const secondIsSeparateColumn =
    nameCells.length >= 2 && !/[\s,]/.test(first.trim()) && !/[\s,]/.test(nameCells[1].trim());
  const parts: NameParts | null = secondIsSeparateColumn
    ? { kind: "pair", a: first.trim(), b: nameCells[1].trim() }
    : partsFromNameCell(first);
  return { parts, klass, klassHeading: false };
}

function analyzeWithHeader(cells: string[], fields: (Field | null)[]): Omit<LineInfo, "source"> {
  let first = "";
  let last = "";
  let name = "";
  let klass = "";
  fields.forEach((field, i) => {
    const cell = (cells[i] ?? "").trim();
    if (!cell || !field) return;
    if (field === "first") first ||= cell;
    else if (field === "last") last ||= cell;
    else if (field === "name") name ||= cell;
    else if (field === "klass") klass ||= normalizeKlass(cell);
  });
  let parts: NameParts | null = null;
  if (first && last) parts = { kind: "known", first, last };
  else if (name) parts = partsFromNameCell(name);
  else if (first || last) parts = { kind: "known", first, last };
  return { parts, klass, klassHeading: false };
}

export function parseStudentList(text: string): ParseResult {
  const lines = text
    .replace(/ /g, " ")
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+$/, ""))
    .filter((l) => l.trim() !== "");
  if (lines.length === 0) return { rows: [], ignored: [], nameOrder: "first-last" };

  const separator = detectSeparator(lines);
  let header: (Field | null)[] | null = null;
  const infos: LineInfo[] = [];
  const ignored: string[] = [];

  for (const line of lines) {
    const cells = splitCells(line, separator);
    // A header can appear at the top or again further down (one per klass).
    const maybeHeader = detectHeader(cells);
    if (maybeHeader) {
      header = maybeHeader;
      ignored.push(line.trim());
      continue;
    }
    const info = header ? analyzeWithHeader(cells, header) : analyzeLine(cells);
    infos.push({ source: line.trim(), ...info });
  }

  // "Efternamn, Förnamn"-style headers settle the order; otherwise vote.
  const vote = infos.reduce((sum, info) => sum + (info.parts ? orderVote(info.parts) : 0), 0);
  const nameOrder: ParseResult["nameOrder"] = vote < 0 ? "last-first" : "first-last";

  const rows: ParsedStudent[] = [];
  let headingKlass = "";
  for (const info of infos) {
    if (info.klassHeading) {
      headingKlass = info.klass;
      ignored.push(info.source);
      continue;
    }
    if (!info.parts) {
      ignored.push(info.source);
      continue;
    }
    const { firstName, lastName } = resolveName(info.parts, nameOrder);
    rows.push({
      firstName: tidyCase(firstName.trim()),
      lastName: tidyCase(lastName.trim()),
      group: info.klass || headingKlass,
      source: info.source,
    });
  }

  return { rows, ignored, nameOrder };
}
