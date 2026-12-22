import assert from 'node:assert/strict';
import test from 'node:test';
import fixtures from './pattern.json' with { type: 'json' };
import { MAX_CHECKBOXES, MAX_COUNT, MAX_INPUT_CHARS, MAX_ROUNDS, parsePattern } from '../src/pattern.ts';

function summarize(round) {
  const out = { round: round.round, total: round.total, boxes: round.checkboxes.map((box) => box.made) };
  if (round.inMR) out.inMR = true;
  if (round.notes.length) out.notes = round.notes;
  return out;
}

for (const fixture of fixtures.cases) {
  test(fixture.name, () => {
    const result = parsePattern(fixture.input);
    // labels and repeats are optional in a fixture round, so only the cases that list them check them.
    const rounds = result.rounds.map((round, index) => {
      const out = summarize(round);
      const expected = fixture.rounds[index] ?? {};
      if (expected.labels) out.labels = round.checkboxes.map((box) => box.label);
      if (expected.repeats) out.repeats = round.checkboxes.map((box) => [box.repeatNumber, box.repeatCount]);
      return out;
    });
    assert.deepEqual(rounds, fixture.rounds);
    assert.deepEqual(result.errors.map((error) => error.message), fixture.errors ?? []);
  });
}

test('Each repeat is one checkbox and each item outside a repeat is one checkbox', () => {
  const [round] = parsePattern('R7: 2 sc, (5 sc, inc) x5, 3 sc, inc = 42').rounds;
  assert.equal(round.checkboxes.length, 8);
  assert.deepEqual(round.checkboxes.map((box) => box.end), [2, 9, 16, 23, 30, 37, 40, 42]);
  assert.deepEqual(round.checkboxes.map((box) => box.label), [
    '2 sc', '(5 sc, inc)', '(5 sc, inc)', '(5 sc, inc)', '(5 sc, inc)', '(5 sc, inc)', '3 sc', 'inc',
  ]);
  assert.deepEqual(round.checkboxes.map((box) => [box.repeatNumber, box.repeatCount]), [
    [1, 1], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [1, 1], [1, 1],
  ]);
  assert.equal(round.items[1].kind, 'group');
  assert.equal(round.items[1].madePerRepeat, 7);
  assert.equal(round.items[1].text, '(5 sc, inc) x5');
});

test('Counts multiply the stitch output', () => {
  const [round] = parsePattern('R1: 3 inc, 2 dec, 4 sc2tog, 2 hdc, 2 dc, tr, st').rounds;
  assert.deepEqual(round.checkboxes.map((box) => box.made), [6, 2, 4, 2, 2, 1, 1]);
  assert.equal(round.total, 18);
});

test('FLO and BLO are kept on the step and do not change its stitches', () => {
  const [round] = parsePattern('R5: 6 sc FLO, (2 sc BLO, inc) x2').rounds;
  assert.equal(round.items[0].step.loop, 'FLO');
  assert.equal(round.items[0].step.made, 6);
  assert.equal(round.items[1].steps[0].loop, 'BLO');
  assert.equal(round.total, 6 + 2 * 4);
});

test('Stitch names and loop markers are case insensitive', () => {
  const [round] = parsePattern('r3: 6 SC flo = 6').rounds;
  assert.equal(round.items[0].step.stitch, 'sc');
  assert.equal(round.items[0].step.loop, 'FLO');
});

test('Header forms: Round, Rnd, and an en dash range', () => {
  const result = parsePattern('Round 1: 6 sc\nRnd 2: 6 inc\nR3 – R4: 12 sc');
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rounds.map((round) => round.round), [1, 2, 3, 4]);
});

test('A range copies are independent objects', () => {
  const { rounds } = parsePattern('R2 to R3: 6 sc');
  rounds[0].items[0].notes.push('changed');
  assert.deepEqual(rounds[1].items[0].notes, []);
  assert.equal(rounds[0].line, 1);
  assert.equal(rounds[1].line, 1);
});

test('A complete flat pattern keeps the counted turning chain, color changes and finishing text', () => {
  const pattern = [
    'SAMPLE CROCHET SCARF',
    'Size: 8 x 12 in',
    'Hook: 5 mm',
    'Yarn: Cotton',
    'A: Blue (1 ball)',
    'Gauge: 4 stitches x 3 rows = 1 in',
    'CH = chain; DC = double crochet.',
    'CH 2 at beginning of row counts as a stitch.',
    'To change colour, finish the last stitch in the next colour.',
    'COLOUR A – BLUE',
    'FOUNDATION: CH 7.',
    'R1: DC in 4th CH from hook (counts as 2 DC), DC in each remaining CH. Turn. (5)',
    'R2: CH 2, (FPDC, BPDC) x2. Turn. (5) Change colour.',
    'COLOUR B – WHITE',
    'R3 to R4: Repeat R2',
    'Fasten off and weave in ends.',
  ].join('\n');
  const { rounds, errors } = parsePattern(pattern);
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map((round) => round.total), [5, 5, 5, 5]);
  assert.deepEqual(rounds.map((round) => round.checkboxes.map((box) => box.made)), [
    [2, 3], [1, 2, 2], [1, 2, 2], [1, 2, 2],
  ]);
  assert.match(rounds[0].source, /^Color A: BLUE\nFoundation: ch 7\nR1:/);
  assert.match(rounds[1].source, /^To change colour, finish the last stitch in the next colour\.\nR2:.*Change colour\.$/);
  assert.match(rounds[2].source, /^Color B: WHITE\nR3:.*\(5\)$/);
  assert.match(rounds[3].source, /\(5\)\nFasten off and weave in ends\.$/);
});

test('A turning chain rule only counts the matching chain at the start of a row', () => {
  const { rounds, errors } = parsePattern([
    'Ch 2 at the beginning of each row counts as one stitch.',
    'R1: ch 2, 3 dc, ch 2 = 4',
    'R2: 4 dc, ch 2 = 4',
    'R3: ch 1, 4 dc = 4',
    'R4: ch 2 (counts as 1 dc), 3 dc = 4',
  ].join('\n'));
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map((round) => round.checkboxes.map((box) => box.made)), [[1, 3], [4], [4], [1, 3]]);
  assert.deepEqual(rounds.map((round) => round.notes), [['ch 2'], ['ch 2'], ['ch 1'], []]);
  assert.equal(rounds[0].checkboxes[0].label, 'ch 2 (counts as 1 stitch)');
  assert.match(parsePattern('R1: ch 2, 3 dc = 4').errors[0].message, /adds up to 3, not 4/);
});

test('An oval foundation keeps both sides and applies explicit increases and loop instructions', () => {
  const { rounds, errors } = parsePattern([
    'Ch 6',
    'R1: sc in 2nd ch, sc in each ch until last, 2 sc in last ch; rotate, 3 sc along other side (9)',
    'R2: (2 sc in each of next 2 sts, sc) x2, 2 dc increases (14)',
    'Row 3: 7 BLO sc, 7 SCBLO (14)',
  ].join('\n'));
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map((round) => round.checkboxes.map((box) => box.made)), [[1, 3, 2, 3], [5, 5, 4], [7, 7]]);
  assert.deepEqual(rounds[2].checkboxes.map((box) => box.label), ['7 sc BLO', '7 sc BLO']);
});

test('Worked slip stitches in groups count, and a separately named join does not', () => {
  const { rounds, errors } = parsePattern([
    'R1: (HHDC, sl st) x3 (6)',
    'R2: ch 1 (counts as st), sl st, (EXdc, sl st) in next st, 2 sl st, sl st to beginning ch 1 (6)',
    'R3: sc, sl st, sc, sl st to first sc (2)',
  ].join('\n'));
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map((round) => round.checkboxes.map((box) => box.made)), [[2, 2, 2], [1, 1, 2, 2], [1, 1]]);
  assert.equal(rounds[1].checkboxes[2].label, '(exdc, sl st) in next st');
  assert.match(parsePattern('R1: sc, sl st, sc, sl st, sl st to first sc (3)').errors[0].message,
    /Say which slip stitches count/);
});

test('A magic ring with a named stitch total counts the starting chain only when stated', () => {
  const { rounds, errors } = parsePattern('R1: MR, ch 3 (counts as first dc), 5 dc in MR, sl st to top of beginning ch 3. (6 dc)');
  assert.deepEqual(errors, []);
  assert.equal(rounds[0].total, 6);
  assert.equal(rounds[0].inMR, true);
  assert.equal(rounds[0].checkboxes[0].made, 1);
  assert.match(parsePattern('R1: 3 sc, 3 dc. (6 dc)').errors[0].message, /round makes more than that type/);
});

test('An open ended row repeat needs the final row number', () => {
  assert.match(parsePattern('Row 2 onward: 5 sc').errors[0].message, /last row number/);
});

test('Errors carry the line number and source text', () => {
  const { errors } = parsePattern('R1: 6 sc\n\n  R2: 6 hdcinc  ');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].line, 3);
  assert.equal(errors[0].text, 'R2: 6 hdcinc');
  assert.equal(errors[0].message, 'Line 3: unknown stitch hdcinc');
});

test('Error messages use no dashes', () => {
  const bad = ['R1: 6 xx', 'R2: 6 sc = 9', 'R3: (2 sc', 'R4: (2 sc)', 'x', 'R5 to R4: 6 sc', 'R6: ((2 sc) x2) x2'];
  for (const line of bad) {
    for (const error of parsePattern(line).errors) assert.doesNotMatch(error.message, /[-–—]/, error.message);
  }
});

test('Input over the size limit is rejected as a whole', () => {
  const big = `R1: ${'6 sc, '.repeat(Math.ceil(MAX_INPUT_CHARS / 6))}6 sc`;
  assert.ok(big.length > MAX_INPUT_CHARS);
  const result = parsePattern(big);
  assert.deepEqual(result.rounds, []);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].line, null);
  assert.match(result.errors[0].message, /longer than 20000/);
});

test('Input at the size limit still parses', () => {
  const lines = [];
  for (let n = 1; n <= 400; n += 1) lines.push(`R${n}: 6 sc`);
  const text = lines.join('\n');
  assert.ok(text.length <= MAX_INPUT_CHARS);
  assert.equal(parsePattern(text).rounds.length, 400);
});

test('Limits on counts, checkboxes, and round count', () => {
  assert.match(parsePattern(`R1: ${MAX_COUNT + 1} sc`).errors[0].message, /between 1 and 999/);
  assert.match(parsePattern('R1: 0 sc').errors[0].message, /between 1 and 999/);
  assert.match(parsePattern('R1: (sc) x0').errors[0].message, /repeat count/);
  assert.match(
    parsePattern(`R1: (sc) x${MAX_COUNT}, (sc) x${MAX_COUNT}`).errors[0].message,
    new RegExp(`at most ${MAX_CHECKBOXES} checkboxes`),
  );
  assert.match(parsePattern(`R1 to R${MAX_ROUNDS + 1}: sc`).errors[0].message, /at most 500 rounds/);
  assert.match(parsePattern('R0: sc').errors[0].message, /start at 1/);
  const many = Array.from({ length: MAX_ROUNDS + 1 }, (_, i) => `R${i + 1}: sc`).join('\n');
  assert.ok(many.length <= MAX_INPUT_CHARS);
  const result = parsePattern(many);
  assert.equal(result.rounds.length, MAX_ROUNDS);
  assert.match(result.errors[0].message, /at most 500 rounds/);
});

test('Empty input gives no rounds and no errors', () => {
  assert.deepEqual(parsePattern(''), { rounds: [], errors: [] });
  assert.deepEqual(parsePattern('\n  \n'), { rounds: [], errors: [] });
});

test('A single stitch with x N is one checkbox per repeat', () => {
  const [round] = parsePattern('R2: inc x6 = 12').rounds;
  assert.equal(round.checkboxes.length, 6);
  assert.deepEqual(round.checkboxes.map((box) => box.made), [2, 2, 2, 2, 2, 2]);
  assert.equal(round.checkboxes[5].end, 12);
  assert.equal(round.items[0].kind, 'group');
  assert.equal(round.items[0].text, '(inc) x6');
  assert.equal(round.total, 12);
});

test('x N after a single stitch works with counts, loops, other symbols and neighbors', () => {
  assert.equal(parsePattern('R1: 2 sc x3 = 6').rounds[0].checkboxes.length, 3);
  assert.equal(parsePattern('R1: sc FLO x4 = 4').rounds[0].items[0].steps[0].loop, 'FLO');
  assert.equal(parsePattern('R1: inc×3 = 6').rounds[0].total, 6);
  const [round] = parsePattern('R1: 2 sc, inc x2, sc = 7').rounds;
  assert.deepEqual(round.checkboxes.map((box) => box.end), [2, 4, 6, 7]);
});

test('x N after a single stitch reports bad repeats and totals', () => {
  assert.deepEqual(parsePattern('R2: inc x6 = 10').errors.map((e) => e.message), ['Line 1: adds up to 12, not 10']);
  assert.deepEqual(parsePattern('R2: inc x0').errors.map((e) => e.message), [
    'Line 1: a repeat count must be between 1 and 999',
  ]);
  assert.deepEqual(parsePattern('R2: hdcinc x6').errors.map((e) => e.message), ['Line 1: unknown stitch hdcinc']);
});

test('Blank lines, code fences and # lines are skipped, and line numbers still count them', () => {
  const text = ['# Body', '', '```text', 'R1: 6 sc = 6', '```', '', '## Notes', 'R2: inc x6 = 12', '```'].join('\n');
  const result = parsePattern(text);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rounds.map((round) => [round.round, round.line]), [[1, 4], [2, 8]]);
});

test('A fence with a language tag or indentation is skipped, but a bad round line still errors', () => {
  const result = parsePattern('  ```text\nR1: 6 sc = 6\n   # comment\nR2: 5 xyz = 5\n```');
  assert.equal(result.rounds.length, 1);
  assert.deepEqual(result.errors.map((error) => error.message), ['Line 4: unknown stitch xyz']);
});

test('A whole markdown section with a fenced pattern pastes without errors', () => {
  const result = parsePattern('## Body\n\n```text\nR1: 6 sc in MR = 6\nR2 to R3: 6 sc = 6\n```\n');
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rounds.map((round) => round.round), [1, 2, 3]);
});

test('A total in parentheses at the end reads like = total', () => {
  const text = [
    'R1: 4sc in MR',
    'R2: (1sc, inc) *2 (6)',
    'R3: (1sc, inc) *3 (9 sts)',
    'R4: (2sc, inc) *3 (12) [marker]',
    'R5: (3sc, inc) *3 (15)',
    'R6: 15sc',
    'R7: 6 sc in MR (6)',
    'R8: 6 sc (6) in MR',
  ].join('\n');
  const result = parsePattern(text);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.rounds.map((round) => round.total), [4, 6, 9, 12, 15, 15, 6, 6]);
  assert.deepEqual(result.rounds.map((round) => round.inMR), [true, false, false, false, false, false, true, true]);
  assert.deepEqual(result.rounds[3].notes, ['marker']);
});

test('A parenthesized total that does not match is an error, and a group without x N still is one', () => {
  assert.deepEqual(parsePattern('R2: (1sc, inc) *2 (7)').errors.map((e) => e.message), ['Line 1: adds up to 6, not 7']);
  assert.equal(parsePattern('R2: (1sc, inc) (6)').errors.length, 1);
  assert.equal(parsePattern('R2: 6 sc = 6 (6)').errors.length, 1);
});

test('A period after the round number works like a colon', () => {
  const { rounds, errors } = parsePattern('R1. 4sc in MR\nR2. (1sc, inc)*2 (6)\nRnd 3 to 4. (2sc, inc)*2 (8)');
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map(({ round, total, inMR }) => [round, total, inMR]), [[1, 4, true], [2, 6, false], [3, 8, false], [4, 8, false]]);
});

test('A round mentioned inside a note is not a second round', () => {
  assert.deepEqual(parsePattern('R5: 6 sc [same as R2: above]').errors, []);
});

test('Square brackets with a repeat are a group, and other brackets stay notes', () => {
  const { rounds, errors } = parsePattern('R2: [sc, inc] x6 = 18\nR3: [2 sc, inc]*6 (24)\nR4: 6 sc [BLO] x2 = 12\nR5: 18 sc [change to pink]');
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map(({ total, checkboxes }) => [total, checkboxes.length, checkboxes[0].label]),
    [[18, 6, '(sc, inc)'], [24, 6, '(2 sc, inc)'], [12, 2, '(6 sc)'], [18, 1, '18 sc']]);
  assert.deepEqual(rounds[2].notes, ['BLO']);
  assert.deepEqual(rounds[3].notes, ['change to pink']);
  assert.deepEqual(parsePattern('R6: [(sc, inc) x2] x3').errors.map((e) => e.message), ['Line 1: nested groups are not allowed']);
});

test('Magic ring wording: in MR, into MR, in a magic ring and in a magic loop', () => {
  const lines = ['R1: 6 sc in magic ring (6)', 'R2: 6 sc into MR', 'R3: 6 sc in a magic loop', 'R4: 6 sc (6) in a magic ring'];
  for (const line of lines) {
    const { rounds, errors } = parsePattern(line);
    assert.deepEqual(errors, [], line);
    assert.deepEqual([rounds[0].total, rounds[0].inMR], [6, true], line);
  }
  assert.equal(parsePattern('R1: 6 sc in magic ring, inc').errors.length, 1);
});

test('A count after the stitch works, but not on both sides', () => {
  const { rounds, errors } = parsePattern('R1: sc 6\nR2: inc 6 (12)\nR3: (sc 2, inc) x6 = 24');
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map(({ total }) => total), [6, 12, 24]);
  assert.equal(rounds[1].checkboxes[0].label, '6 inc');
  assert.deepEqual(parsePattern('R1: 6 sc 6').errors.map((e) => e.message), ['Line 1: give the count once, such as 6 sc']);
});

test('around takes its count from the total, and is never guessed', () => {
  const ok = parsePattern('R1: 6 sc around\nR2: sc around (18)\nR3: inc in each st around (12)\nR4: dec around = 6\nR5: 6 sc FLO around');
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.rounds.map(({ total, checkboxes }) => [total, checkboxes[0].label]),
    [[6, '6 sc'], [18, '18 sc'], [12, '6 inc'], [6, '6 dec'], [6, '6 sc FLO']]);
  assert.equal(ok.rounds[2].items[0].step.count, 6);
  assert.equal('around' in ok.rounds[1].items[0].step, false);
  const messages = (text) => parsePattern(text).errors.map((e) => e.message);
  assert.deepEqual(messages('R4: sc around'), ['Line 1: add the total, such as sc around = 18, or write the count, such as 18 sc']);
  assert.deepEqual(messages('R4: inc around = 13'), ['Line 1: inc around cannot make 13 stitches']);
  assert.deepEqual(messages('R4: 2 sc in each st around (12)'), ['Line 1: "2 sc in each st around" is unclear. Write inc around = 12, or 12 sc']);
  assert.deepEqual(messages('R4: sc around, inc'), ['Line 1: "around" means the whole round, so put it on its own, such as sc around = 18']);
  assert.equal(messages('R4: (sc around, inc) x2').length, 1);
});

test('hdc2tog and dc2tog make one stitch each', () => {
  assert.deepEqual(parsePattern('R5: hdc2tog, dc2tog, 4 sc = 6').errors, []);
});

test('A period at the end of a line or before the total is ignored', () => {
  const { rounds, errors } = parsePattern('R1: 6 sc in MR.\nR2: (sc, inc) x3. (9)\nR3: (2 sc, inc) x3 (12).\nR4: 12 sc. [marker]\nR5: 12 sc = 12.');
  assert.deepEqual(errors, []);
  assert.deepEqual(rounds.map(({ total, inMR }) => [total, inMR]), [[6, true], [9, false], [12, false], [12, false], [12, false]]);
  assert.equal(parsePattern('R6: 6 sc. inc').errors.length, 1);
});
