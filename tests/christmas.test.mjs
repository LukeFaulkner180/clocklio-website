import test from 'node:test';
import assert from 'node:assert/strict';
import { christmasOfferActive, christmasQuote } from '../public/christmas.js';

const december = Date.parse('2026-12-03T12:00:00Z');

test('Christmas offer begins in December and ends at midnight after 31 December UK time', () => {
  assert.equal(christmasOfferActive(Date.parse('2026-11-30T23:59:59.999Z')), false);
  assert.equal(christmasOfferActive(Date.parse('2026-12-01T00:00:00Z')), true);
  assert.equal(christmasOfferActive(Date.parse('2026-12-31T23:59:59.999Z')), true);
  assert.equal(christmasOfferActive(Date.parse('2027-01-01T00:00:00Z')), false);
  assert.equal(christmasOfferActive(Date.parse('2027-12-03T12:00:00Z')), false);
  assert.equal(christmasOfferActive(NaN), false);
});

test('all Clockx annual tiers show the first-year saving with integer-pence rounding', () => {
  for (const [employees, allowance, original, firstYear] of [
    [1, 5, 14999, 13499], [5, 5, 14999, 13499],
    [6, 10, 21999, 19799], [10, 10, 21999, 19799],
    [11, 20, 36999, 33299], [20, 20, 36999, 33299],
  ]) {
    const quote = christmasQuote('clocking', employees, 'year', december);
    assert.deepEqual(quote, { employeeLimit: allowance, originalPence: original,
      discountPence: original - firstYear, firstYearPence: firstYear });
  }
});

test('monthly, Full Workspace, custom plans and expired offers receive no Christmas quote', () => {
  for (const [packageCode, employees, billing, now] of [
    ['clocking', 5, 'month', december], ['full', 5, 'year', december],
    ['clocking', 21, 'year', december], ['clocking', 0, 'year', december],
    ['clocking', 5.5, 'year', december],
    ['clocking', 5, 'year', Date.parse('2027-01-01T00:00:00Z')],
  ]) assert.equal(christmasQuote(packageCode, employees, billing, now), null);
});
