const assert = require('node:assert/strict');
const test = require('node:test');
const { checkRate, readSnapshot } = require('../gate.cjs');
const fixture = require('./catalog.json');
const selection = { operation: 'image-to-video', resolution: '720p', duration: 5, unit: 'second', revision: 1, when: { audio: false } };
const run = (ceiling, selected = selection, catalog = fixture) =>
  checkRate(catalog, 'synthetic-video-model', selected, ceiling);

test('the exact ceiling permits the row', () => {
  assert.deepEqual(run('0.125001'), { amount: '0.125001', unit: 'second' });
});
test('one microdollar over the ceiling fails', () => {
  assert.throws(() => run('0.125000'), /exceeds/);
});
test('conditions select the appropriate pricing row', () => {
  assert.equal(run('0.23', { ...selection, when: { audio: true } }).amount, '0.210000');
  assert.throws(() => run('0.23', { ...selection, when: {} }), /exactly one price row/);
});
test('an ambiguous result fails', () => {
  const copy = structuredClone(fixture);
  copy.models[0].prices.push(copy.models[0].prices[0]);
  assert.throws(() => run('1', selection, copy), /exactly one price row/);
});
test('a different currency and excessive decimal precision fail', () => {
  assert.throws(() => run('1', selection, { ...fixture, currency: 'EUR' }), /USD catalog/);
  assert.throws(() => run('0.1250001'), /up to six decimal places/);
});
test('a path outside the workspace is rejected', () => {
  assert.throws(() => readSnapshot(__dirname, '../gate.cjs'), /inside/);
});
