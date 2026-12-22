import assert from 'node:assert/strict';
import test from 'node:test';
import { announcementFor, currentCountText } from '../src/announcements.ts';

const base = {
  action: 'add', before: { round: 3, count: 5 }, after: { round: 3, count: 6 }, completedRound: null,
  patternFinished: false, allDone: 'All 3 rounds done', extraNumber: null, target: 12,
};
const say = (change) => announcementFor({ ...base, ...change });

test('plain counting and group checks are silent, so quick counting never talks over itself', () => {
  for (const action of ['add', 'addBatch', 'checkGroup', 'uncheckGroup', 'setDefaultTarget']) assert.equal(say({ action }), null);
});

test('a finished round says so once, and a round change names the new round', () => {
  assert.equal(say({ completedRound: 3, after: { round: 4, count: 0 } }), 'Round 3 complete. Round 4');
  assert.equal(say({ completedRound: 3, after: { round: 3, count: 12 } }), 'Round 3 complete');
  assert.equal(say({ completedRound: 3, after: { round: 4, count: 0 }, extraNumber: 2 }), 'Round 3 complete. Extra round 2');
});

test('the last pattern round speaks Pattern complete with the round count, not a round change', () => {
  assert.equal(say({ completedRound: 3, patternFinished: true, after: { round: 3, count: 12 } }), 'Pattern complete. All 3 rounds done.');
});

test('Undo speaks only what the user cannot hear: the round it went back to, or the new count', () => {
  assert.equal(say({ action: 'undo', before: { round: 4, count: 0 }, after: { round: 3, count: 11 } }), 'Back to round 3');
  assert.equal(say({ action: 'undo', before: { round: 6, count: 0 }, after: { round: 5, count: 3 }, extraNumber: 1 }), 'Back to extra round 1');
  assert.equal(say({ action: 'undo', after: { round: 3, count: 4 } }), 'Undone. 4 of 12 stitches');
});

test('Next round, Keep counting and Reset round are spoken', () => {
  assert.equal(say({ action: 'nextRound', after: { round: 4, count: 0 } }), 'Round 4');
  assert.equal(say({ action: 'nextRound', after: { round: 5, count: 0 }, extraNumber: 1 }), 'Extra round 1. Not part of the pattern');
  assert.equal(say({ action: 'resetRound', after: { round: 3, count: 0 } }), 'Round reset. 0 of 12 stitches');
});

test('Read current count gives the round, count, what is left and the groups', () => {
  const input = { round: 7, extraNumber: null, count: 14, target: 42, remaining: 28, overage: 0, groupsDone: 2, groups: 6, patternFinished: false, allDone: 'All 9 rounds done' };
  assert.equal(currentCountText(input), 'Round 7. 14 of 42 stitches, 28 remaining. 2 of 6 groups done');
  assert.equal(currentCountText({ ...input, groups: 0, groupsDone: null, count: 45, remaining: 0, overage: 3 }), 'Round 7. 45 of 42 stitches, 3 over target');
  assert.equal(currentCountText({ ...input, extraNumber: 1, groups: 0, groupsDone: null }), 'Extra round 1. 14 of 42 stitches, 28 remaining');
  assert.equal(currentCountText({ ...input, patternFinished: true }), 'Pattern complete. All 9 rounds done.');
});
