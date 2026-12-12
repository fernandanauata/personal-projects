import assert from 'node:assert/strict';
import { test } from 'node:test';
import { announce, mountAnnouncer } from '../src/announcer.ts';

test('one region speaks the latest message, including a repeat', (context) => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const regions = [];
  const doc = {
    createElement: () => ({ textContent: '', attributes: {}, setAttribute(key, value) { this.attributes[key] = value; } }),
    body: { append: (element) => regions.push(element) },
  };
  mountAnnouncer(doc);
  assert.equal(regions.length, 1);
  assert.equal(regions[0].attributes.role, 'status');
  assert.equal(regions[0].textContent, '');

  announce('Saving setup');
  announce('Setup saved.');
  context.mock.timers.tick(100);
  assert.equal(regions[0].textContent, 'Setup saved.');

  announce('Setup saved.');
  assert.equal(regions[0].textContent, '');
  context.mock.timers.tick(100);
  assert.equal(regions[0].textContent, 'Setup saved.');
  assert.equal(regions.length, 1);
});
