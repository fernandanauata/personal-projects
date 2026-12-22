// Pattern parser for pasted round lines. Pure functions only: no UI, no storage.
// Format spec lives in docs/handoff.md under "C1 result".

export const MAX_INPUT_CHARS = 20000;
export const MAX_ROUNDS = 500;
export const MAX_ROUND_NUMBER = 9999;
export const MAX_COUNT = 999;
export const MAX_CHECKBOXES = 1000;

/** Stitches made by one of each stitch. dec, invdec and sc2tog make 1 from 2. */
export const STITCH_MADE: Readonly<Record<string, number>> = {
  sc: 1,
  hdc: 1,
  dc: 1,
  tr: 1,
  st: 1,
  inc: 2,
  dec: 1,
  invdec: 1,
  sc2tog: 1,
  hdc2tog: 1,
  dc2tog: 1,
};

/** Stitches that use two stitches of the round below to make one. They cannot take "in next". */
const WORKS_OVER_TWO = new Set(['dec', 'invdec', 'sc2tog', 'hdc2tog', 'dc2tog']);

/**
 * Steps that make no stitch: a chain such as "ch 1", and a slip stitch that joins the round. They are
 * read, kept as notes and never counted. A slip stitch worked as a stitch must be written another way.
 */
const UNCOUNTED = /^(?:ch\s*(\d+)|sl\s*st(?:\s+to\s+(?:join|(?:the\s+)?first\s+(?:st|sc|stitch)))?)$/i;

/** The normalized note for an uncounted step such as "ch 1" or "sl st", or null for any other text. */
export function uncountedStep(text: string): string | null {
  const match = UNCOUNTED.exec(text.trim());
  if (!match) return null;
  return match[1] === undefined ? 'sl st' : `ch ${parseCount(match[1], 'a chain count')}`;
}

export type Loop = 'FLO' | 'BLO';

export interface StitchStep {
  /** Text as normalized, such as "6 sc FLO". */
  text: string;
  count: number;
  stitch: string;
  loop: Loop | null;
  /** Stitches made: count times the stitch output. */
  made: number;
}

/** A step as read, before a count implied by "around" is filled in from the total. */
interface ReadStep extends StitchStep {
  /** The step said "around" or "in each st". */
  around: boolean;
  /** The step gave no count, so "around" takes it from the total. */
  countMissing: boolean;
}

export interface SingleItem {
  kind: 'single';
  text: string;
  step: StitchStep;
  made: number;
  notes: string[];
}

export interface GroupItem {
  kind: 'group';
  /** Normalized, such as "(5 sc, inc) x6". */
  text: string;
  steps: StitchStep[];
  repeat: number;
  madePerRepeat: number;
  made: number;
  notes: string[];
}

export type PatternItem = SingleItem | GroupItem;

export interface Checkbox {
  /** Item text, such as "2 sc" or "(5 sc, inc)". */
  label: string;
  /** Stitches made by this checkbox. */
  made: number;
  /** Stitch position when this checkbox is done. */
  end: number;
  /** Index into the round's items. */
  itemIndex: number;
  /** 1 based repeat number within a group, otherwise 1. */
  repeatNumber: number;
  /** Repeat total for the group, otherwise 1. */
  repeatCount: number;
}

export interface PatternRound {
  round: number;
  /** 1 based line the round came from. A range shares one line. */
  line: number;
  /** Source line, trimmed. */
  source: string;
  items: PatternItem[];
  checkboxes: Checkbox[];
  /** Stitches made in the round. */
  total: number;
  inMR: boolean;
  /** Every bracketed note, in order. */
  notes: string[];
}

export interface PatternError {
  /** 1 based line, or null when the whole input is rejected. */
  line: number | null;
  /** The offending source line, trimmed. Empty for whole input errors. */
  text: string;
  /** Full message, such as "Line 4: unknown stitch hdcinc". */
  message: string;
}

export interface PatternResult {
  /** Rounds from lines that parsed, in input order. Save only when errors is empty. */
  rounds: PatternRound[];
  errors: PatternError[];
}

class LineError extends Error {}

function fail(message: string): never {
  throw new LineError(message);
}

const NOTE_OPEN = '\u0001';
const NOTE_CLOSE = '\u0002';
const NOTE_TOKEN = /\u0001(\d+)\u0002/g;

/** True when every comma separated part reads as a stitch, such as "sc, inc". */
function readsAsStitches(text: string): boolean {
  try {
    return text.split(',').every((part) => !readStep(part.trim()).around);
  } catch {
    return false;
  }
}

/**
 * Replace each [note] with a token so commas, parentheses and = inside notes are inert.
 * Square brackets holding stitches and followed by a repeat, such as "[sc, inc] x6", are a group instead.
 */
function maskNotes(text: string, notes: string[]): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '[') {
      const end = text.indexOf(']', i + 1);
      if (end < 0) fail('missing ] to close a note');
      const inner = text.slice(i + 1, end);
      if (inner.includes('[')) fail('notes cannot contain [');
      const rest = text.slice(end + 1);
      const repeated = REPEAT_AFTER.test(rest);
      // A number alone in square brackets is the round's total, like (18). It goes at the end.
      if (!repeated && /^\d+\s*(?:sts?|stitches)?$/i.test(inner.trim())) {
        if (!BRACKET_TOTAL_END.test(rest)) fail('a total in square brackets goes at the end of the line, such as [18]');
        out += `(${inner.trim()})`;
        i = end + 1;
        continue;
      }
      if (repeated && /[()]/.test(inner)) fail('nested groups are not allowed');
      if (repeated && readsAsStitches(inner)) {
        out += `(${inner})`;
        i = end + 1;
        continue;
      }
      notes.push(inner.trim());
      out += `${NOTE_OPEN}${notes.length - 1}${NOTE_CLOSE}`;
      i = end + 1;
    } else if (c === ']') {
      fail('found ] without a [');
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

function splitNotes(text: string, notes: string[]): { text: string; found: string[] } {
  const found: string[] = [];
  const rest = text.replace(NOTE_TOKEN, (_all, index: string) => {
    const note = notes[Number(index)];
    if (note) found.push(note);
    return ' ';
  });
  return { text: rest.replace(/\s+/g, ' ').trim(), found };
}

const REPEAT_AFTER = /^\s*(?:[x×*]\s*\d+|\d+\s*times?\b)/i;
// "in MR", "into MR", "in a magic ring" and "in a magic loop" all mean the round starts in a magic ring.
const MAGIC_RING = String.raw`(?:in|into)\s+(?:an?\s+|the\s+)?(?:MR|magic\s+ring|magic\s+loop)`;
// Only notes, "in MR" and a final period may follow a total in square brackets.
const BRACKET_TOTAL_END = new RegExp(String.raw`^(?:\s*\[[^\]]*\])*(?:\s+${MAGIC_RING})?\s*\.?\s*$`, 'i');
const IN_MR = new RegExp(String.raw`(^|\s)${MAGIC_RING}\s*$`, 'i');
// A total in parentheses at the end, with any notes and an "in MR" after it.
const BARE_TOTAL = new RegExp(String.raw`^(.*?)\(\s*(\d+)\s*(?:sts?|stitches)?\s*\)((?:\s*\u0001\d+\u0002)*(?:\s+${MAGIC_RING})?)\s*$`, 'is');

/** Drops one period at the end, ignoring notes after it, as in "(sc, inc) x6." */
function dropFinalPeriod(text: string): string {
  return text.replace(/\.((?:\s*\u0001\d+\u0002)*\s*)$/, '$1');
}

function stripInMR(text: string): { text: string; inMR: boolean } {
  const match = IN_MR.exec(text);
  if (!match) return { text, inMR: false };
  return { text: text.slice(0, match.index), inMR: true };
}

function parseCount(digits: string, what: string): number {
  const value = Number(digits);
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_COUNT) {
    fail(`${what} must be between 1 and ${MAX_COUNT}`);
  }
  return value;
}

/**
 * Reads "[count] stitch [count] [FLO|BLO] [in each st] [around]". The count may come before or
 * after the stitch, as in "6 sc" or "sc 6", but not both.
 */
function readStep(text: string): ReadStep {
  if (/^\d+\s*times?$/i.test(text)) fail(`"${text}" goes right after a group, such as (sc, inc) ${text}`);
  if (/^ch$/i.test(text)) fail('ch needs a count, such as ch 1');
  if (/^(?:\d+\s*)?(?:ch|chain)\b/i.test(text)) {
    fail(`"${text}": ch is not counted, and it cannot go inside a group or take a repeat. Write it on its own, such as ch 1`);
  }
  if (/^(?:\d+\s*)?sl\s*st\b/i.test(text)) {
    fail(`"${text}" is unclear. A slip stitch that joins is not counted and is written sl st. To count worked slip stitches, write st`);
  }
  const match = /^(?:(\d+)\s*)?([a-z][a-z0-9]*)(?:\s+(\d+))?(?:\s+(flo|blo))?(\s+in\s+(?:each|every)\s+(?:st|stitch))?(\s+in\s+(?:the\s+)?next\s+(?:(\d+)\s+)?(?:sts?|stitch(?:es)?))?(\s+around)?$/i.exec(text);
  if (!match) fail(`can't read "${text}"`);
  const [, before, word, after, loopWord, eachStitch, nextPart, nextCount, around] = match;
  const stitch = word.toLowerCase();
  const output = STITCH_MADE[stitch];
  if (output === undefined) fail(`unknown stitch ${word}`);
  if (before !== undefined && after !== undefined) fail(`give the count once, such as ${before} ${stitch}`);
  const loop = loopWord ? (loopWord.toUpperCase() as Loop) : null;
  if (nextPart) {
    if (eachStitch || around) fail(`"${text}" is unclear. Use in next or in each, not both`);
    if (after !== undefined) fail(`"${text}" is unclear. Write ${after} ${stitch} in next st, or ${stitch} in next ${after} st`);
    if (WORKS_OVER_TWO.has(stitch)) fail(`"${text}" is unclear, because ${stitch} works over 2 stitches. Write ${stitch} alone, such as 3 ${stitch}`);
    // "2 sc in next 3 st" could mean 2 sc in each of the 3 stitches, so it is never read as one total.
    if (before !== undefined && nextCount !== undefined) {
      fail(`"${text}" is unclear. Write (${before} ${stitch} in next st) x${nextCount}, or ${stitch} in next ${nextCount} st`);
    }
    const stitches = nextCount === undefined ? undefined : parseCount(nextCount, 'a stitch count');
    const worked = stitches ?? (before === undefined ? 1 : parseCount(before, 'a stitch count'));
    const lead = before === undefined ? '' : `${worked} `;
    return {
      text: `${lead}${stitch}${loop ? ` ${loop}` : ''} in next ${stitches === undefined ? '' : `${stitches} `}st`,
      count: worked, stitch, loop, made: worked * output, around: false, countMissing: false,
    };
  }
  const digits = before ?? after;
  // "2 sc in each st" means 2 sc into every stitch, which is an increase, so it is never read as 2 sc.
  if (eachStitch && digits !== undefined) fail(`"${text}" is unclear. Write inc around = 12, or 12 sc`);
  const count = digits === undefined ? 1 : parseCount(digits, 'a stitch count');
  const normalized = `${digits === undefined ? '' : `${count} `}${stitch}${loop ? ` ${loop}` : ''}`;
  return {
    text: normalized, count, stitch, loop, made: count * output,
    around: Boolean(eachStitch || around), countMissing: digits === undefined,
  };
}

/** A step inside a line with other items or a repeat, where "around" cannot apply. */
function parseStitch(text: string): StitchStep {
  const { around, countMissing: _missing, ...step } = readStep(text);
  if (around) fail('"around" means the whole round, so put it on its own, such as sc around = 18');
  return step;
}

/** Split on commas outside parentheses. Rejects nesting and unbalanced parentheses. */
function splitTopLevel(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '(') {
      depth += 1;
      if (depth > 1) fail('nested groups are not allowed');
    } else if (c === ')') {
      depth -= 1;
      if (depth < 0) fail('found ) without a (');
    } else if (c === ',' && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  if (depth !== 0) fail('missing ) to close a group');
  parts.push(text.slice(start));
  return parts;
}

function parseItem(text: string, notes: string[]): GroupItem | SingleItem {
  if (!text.startsWith('(')) {
    // A single stitch with a repeat, such as "inc x6", is a group of one stitch.
    const repeated = /^(.*?)(?:\s*[x×*]\s*(\d+)|\s+(\d+)\s*times?)$/i.exec(text);
    if (repeated && repeated[1]) {
      const repeat = parseCount(repeated[2] ?? repeated[3], 'a repeat count');
      const step = parseStitch(repeated[1].trim());
      return {
        kind: 'group',
        text: `(${step.text}) x${repeat}`,
        steps: [step],
        repeat,
        madePerRepeat: step.made,
        made: step.made * repeat,
        notes,
      };
    }
    const step = readStep(text);
    return { kind: 'single', text: step.text, step, made: step.made, notes };
  }
  const close = text.indexOf(')');
  const inner = text.slice(1, close).trim();
  const after = text.slice(close + 1).trim();
  if (!inner) fail('a group needs stitches inside the parentheses');
  if (!after) fail('a group needs a repeat such as x6 or 6 times');
  const match = /^(?:[x×*]\s*(\d+)|(\d+)\s*times?)$/i.exec(after);
  if (!match) fail(`can't read "${text}"`);
  const repeat = parseCount(match[1] ?? match[2], 'a repeat count');
  const steps = inner.split(',').map((part) => {
    const trimmed = part.trim();
    if (!trimmed) fail('empty item, check for extra commas');
    return parseStitch(trimmed);
  });
  const madePerRepeat = steps.reduce((sum, step) => sum + step.made, 0);
  return {
    kind: 'group',
    text: `(${steps.map((step) => step.text).join(', ')}) x${repeat}`,
    steps,
    repeat,
    madePerRepeat,
    made: madePerRepeat * repeat,
    notes,
  };
}

/**
 * "sc around" and "inc in each st around" take their count from the total, so "inc around = 12" is 6 inc.
 * They must be the only item, and without a total the count must be written.
 */
function resolveAround(items: PatternItem[], declared: number | null) {
  items.forEach((item, index) => {
    if (item.kind !== 'single') return;
    const { around, countMissing, ...step } = item.step as ReadStep;
    if (around === undefined) return;
    item.step = step;
    if (!around) return;
    if (items.length > 1) fail('"around" means the whole round, so put it on its own, such as sc around = 18');
    if (!countMissing) return;
    if (declared === null) fail(`add the total, such as ${step.stitch} around = 18, or write the count, such as 18 ${step.stitch}`);
    const output = STITCH_MADE[step.stitch];
    if (declared % output !== 0) fail(`${step.stitch} around cannot make ${declared} stitches`);
    const count = parseCount(String(declared / output), 'a stitch count');
    const text = `${count} ${step.stitch}${step.loop ? ` ${step.loop}` : ''}`;
    items[index] = { ...item, text, step: { ...step, text, count, made: declared }, made: declared };
  });
}

interface ParsedBody {
  items: PatternItem[];
  checkboxes: Checkbox[];
  total: number;
  inMR: boolean;
  notes: string[];
}

function parseBody(body: string): ParsedBody {
  const notes: string[] = [];
  const masked = dropFinalPeriod(maskNotes(body, notes).trim());
  let inMR = false;
  let head = masked;
  let declared: number | null = null;

  const equals = masked.indexOf('=');
  if (equals >= 0) {
    if (masked.indexOf('=', equals + 1) >= 0) fail('only one = total is allowed');
    const tailParts = splitNotes(masked.slice(equals + 1), notes);
    const tail = stripInMR(tailParts.text);
    inMR = tail.inMR;
    const match = /^(\d+)\s*(?:sts?|stitches)?$/i.exec(tail.text);
    if (!match) fail(`can't read the total "${tail.text}"`);
    declared = Number(match[1]);
    head = masked.slice(0, equals);
  } else {
    // A total in parentheses at the end, such as "(6)" or "(6 sts)", reads like "= 6".
    // A group always needs "x N", so a parenthesis holding only a number is never a group.
    const bare = BARE_TOTAL.exec(masked);
    if (bare) {
      declared = Number(bare[2]);
      head = `${bare[1]}${bare[3]}`;
    }
  }

  const headParts = stripInMR(dropFinalPeriod(head.trim()).trim());
  inMR = inMR || headParts.inMR;
  head = headParts.text;

  const pieces = splitTopLevel(head);
  const items: PatternItem[] = [];
  let leading: string[] = [];
  const onlyNotes = pieces.every((piece) => !splitNotes(piece, notes).text);
  if (onlyNotes) fail('no stitches');

  let skipped = false;
  for (const piece of pieces) {
    let { text, found } = splitNotes(piece, notes);
    // ch and sl st make no stitch, so they join the notes of the item beside them.
    const uncounted = text ? uncountedStep(text) : null;
    if (uncounted) {
      notes.push(uncounted);
      found = [...found, uncounted];
      text = '';
      skipped = true;
    }
    if (!text) {
      if (found.length === 0) fail('empty item, check for extra commas');
      const previous = items[items.length - 1];
      if (previous) previous.notes.push(...found);
      else leading = leading.concat(found);
      continue;
    }
    items.push(parseItem(text, [...leading, ...found]));
    leading = [];
  }
  if (!items.length) fail('no stitches');
  resolveAround(items, declared);

  let boxCount = 0;
  for (const item of items) boxCount += item.kind === 'group' ? item.repeat : 1;
  if (boxCount > MAX_CHECKBOXES) fail(`a round can have at most ${MAX_CHECKBOXES} checkboxes`);

  const checkboxes: Checkbox[] = [];
  let position = 0;
  items.forEach((item, itemIndex) => {
    if (item.kind === 'single') {
      position += item.made;
      checkboxes.push({
        label: item.text,
        made: item.made,
        end: position,
        itemIndex,
        repeatNumber: 1,
        repeatCount: 1,
      });
      return;
    }
    const label = `(${item.steps.map((step) => step.text).join(', ')})`;
    for (let n = 1; n <= item.repeat; n += 1) {
      position += item.madePerRepeat;
      checkboxes.push({
        label,
        made: item.madePerRepeat,
        end: position,
        itemIndex,
        repeatNumber: n,
        repeatCount: item.repeat,
      });
    }
  });

  if (declared !== null && declared !== position) {
    fail(`adds up to ${position}, not ${declared}${skipped ? '. ch and sl st are not counted, so leave them out of the total' : ''}`);
  }
  return { items, checkboxes, total: position, inMR, notes: notes.filter(Boolean) };
}

const HEADER = /^\s*(?:round|rnd|r)\s*(\d+)\s*(?:(?:to|[-–—])\s*(?:round|rnd|r)?\s*(\d+)\s*)?[:.](.*)$/i;
// Another round header inside a line, outside notes, such as the R2 in "R1. 4 sc in MR R2. 6 inc".
const SECOND_HEADER = /(?:^|[\s,;)])(?:round|rnd|r)\s*(\d+)\s*[:.]/i;

function parseLine(source: string, line: number, claimed: Map<number, number>): PatternRound[] {
  const header = HEADER.exec(source);
  if (!header) fail('expected a round such as R7: 5 sc');
  const first = Number(header[1]);
  const last = header[2] === undefined ? first : Number(header[2]);
  if (first < 1 || last < 1) fail('round numbers start at 1');
  if (first > MAX_ROUND_NUMBER || last > MAX_ROUND_NUMBER) {
    fail(`round numbers go up to ${MAX_ROUND_NUMBER}`);
  }
  if (last < first) fail(`R${first} to R${last} ends before it starts`);
  if (last - first + 1 > MAX_ROUNDS) fail(`a range can cover at most ${MAX_ROUNDS} rounds`);

  const second = SECOND_HEADER.exec(header[3].replace(/\[[^\]]*\]/g, ''));
  if (second) fail(`R${second[1]} is on the same line. Put each round on its own line`);
  const parsed = parseBody(header[3]);

  for (let round = first; round <= last; round += 1) {
    const earlier = claimed.get(round);
    if (earlier !== undefined) fail(`R${round} already appears on line ${earlier}`);
  }

  const rounds: PatternRound[] = [];
  for (let round = first; round <= last; round += 1) {
    rounds.push({ round, line, source, ...structuredClone(parsed) });
  }
  return rounds;
}

/** Parse pasted pattern text. One round or range per line; blank, code fence and # lines are skipped. */
export function parsePattern(input: string): PatternResult {
  if (input.length > MAX_INPUT_CHARS) {
    return {
      rounds: [],
      errors: [
        {
          line: null,
          text: '',
          message: `Pattern is longer than ${MAX_INPUT_CHARS} characters`,
        },
      ],
    };
  }

  const rounds: PatternRound[] = [];
  const errors: PatternError[] = [];
  const claimed = new Map<number, number>();

  input.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const source = raw.trim();
    // Blank lines, markdown code fences and # headings are skipped. Line numbers still count them.
    if (!source || source.startsWith('```') || source.startsWith('#')) return;
    const line = index + 1;
    try {
      const parsed = parseLine(source, line, claimed);
      if (rounds.length + parsed.length > MAX_ROUNDS) {
        fail(`a pattern can have at most ${MAX_ROUNDS} rounds`);
      }
      for (const round of parsed) claimed.set(round.round, line);
      rounds.push(...parsed);
    } catch (error) {
      if (!(error instanceof LineError)) throw error;
      errors.push({ line, text: source, message: `Line ${line}: ${error.message}` });
    }
  });

  return { rounds, errors };
}
