import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePattern } from '../src/pattern.ts';
import { previewRows, summarizePattern } from '../src/patternPreview.ts';

test('A range is one preview row and a single round keeps its group count', () => {
  const { rounds } = parsePattern('R1: 6 sc in MR = 6\nR2: inc x6 = 12\nR3 to R5: 12 sc = 12\nR6: 2 sc, (4 sc, inc) x2, 2 sc = 16');
  assert.deepEqual(previewRows(rounds).map((row) => [row.label, row.groups, row.total, row.inMR]), [
    ['R1', 1, 6, true], ['R2', 6, 12, false], ['R3 to R5', 1, 12, false], ['R6', 4, 16, false],
  ]);
});

test('Summary counts rounds, lines and stitches, and handles empty input', () => {
  assert.equal(summarizePattern([]), 'No pattern lines.');
  assert.equal(summarizePattern(parsePattern('R1: 6 sc = 6').rounds), '1 round from 1 line, 6 stitches in all.');
  assert.equal(summarizePattern(parsePattern('R1: sc = 1').rounds), '1 round from 1 line, 1 stitch in all.');
  assert.equal(summarizePattern(parsePattern('R1 to R3: 6 sc = 6').rounds), '3 rounds from 1 line, 18 stitches in all.');
});

test('Rows only cover lines that parsed', () => {
  const result = parsePattern('R1: 6 sc = 6\nR2: 6 hdcinc = 12');
  assert.equal(result.errors.length, 1);
  assert.deepEqual(previewRows(result.rounds).map((row) => row.label), ['R1']);
});

test('ch and sl st are listed as not counted', () => {
  const { rounds } = parsePattern('R1: ch 1, 6 sc, sl st\nR2: 6 sc [a note]');
  assert.deepEqual(previewRows(rounds).map((row) => row.uncounted), [['ch 1', 'sl st'], []]);
});

test('An alternating repeat shows both targets and resolves the instruction for each round', () => {
  const { rounds, errors } = parsePattern('R1 5 dc\nR2 2 dc, 4 bpdc\nR3 to R8 Repeat R1 and R2');
  assert.deepEqual(errors, []);
  assert.deepEqual(previewRows(rounds).map(({ label, groups, total }) => [label, groups, total]), [
    ['R1', 1, 5], ['R2', 2, 6], ['R3, R5 … R7', 1, 5], ['R4, R6 … R8', 2, 6],
  ]);
  assert.equal(summarizePattern(rounds), '8 rounds from 3 lines, 44 stitches in all.');
  assert.equal(rounds[6].source, 'R7: 5 dc');
  assert.equal(rounds[7].source, 'R8: 2 dc, 4 bpdc');
  rounds[2].items[0].notes.push('first copy only');
  assert.deepEqual(rounds[4].items[0].notes, []);
});
