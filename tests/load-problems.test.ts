import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countOf, findLoadProblems, joinNames } from '../src/lib/loadProblems.ts';
import { closedPageText } from '../src/lib/moduleAccess.ts';
import { occupancyTotals } from '../src/lib/properties.ts';
import { percentFull } from '../src/lib/equipment.ts';
import { statusLabel } from '../src/lib/statusLabel.ts';

const ok = { status: 'fulfilled', value: [] } as const;
const failedWith = (status: number) => ({ status: 'rejected', reason: Object.assign(new Error('x'), { status }) }) as const;

test('refused requests are told apart from broken ones', () => {
  const problems = findLoadProblems(['invoices', 'polls', 'funds'], [failedWith(403), ok, failedWith(500)]);
  assert.deepEqual(problems.refused, ['invoices']);
  assert.deepEqual(problems.broken, ['funds']);
  assert.deepEqual([...problems.failed], ['invoices', 'funds']);
  assert.deepEqual(findLoadProblems(['a'], [{ status: 'rejected', reason: undefined }]).broken, ['a']);
});

test('a count that did not load is never shown as zero', () => {
  const problems = findLoadProblems(['invoices', 'polls'], [failedWith(403), ok]);
  assert.equal(countOf(problems, 0, 'invoices'), 'Unavailable');
  assert.equal(countOf(problems, 0, 'polls'), 0);
  assert.equal(countOf(problems, 0, 'polls', 'invoices'), 'Unavailable');
});

test('names read as a sentence', () => {
  assert.equal(joinNames(['bills']), 'bills');
  assert.equal(joinNames(['bills', 'polls']), 'bills and polls');
  assert.equal(joinNames(['bills', 'polls', 'surveys']), 'bills, polls and surveys');
});

test('a closed module is not described as the whole workspace being off', () => {
  const text = closedPageText({ reason: 'module_disabled', message: 'The Mana Community Admin workspace is not enabled for this organisation.' });
  assert.match(text, /^This module is not switched on/);
  assert.equal(closedPageText({ reason: 'not_ready', message: 'Verifying' }), 'Verifying');
});

test('units on hold are neither occupied nor vacant', () => {
  assert.deepEqual(occupancyTotals({ totalUnits: 10, occupiedUnits: 6, towers: [{ vacantCount: 2 }, { vacantCount: 1 }] }), { total: 10, occupied: 6, vacant: 3 });
  assert.deepEqual(occupancyTotals({}), { total: 0, occupied: 0, vacant: 0 });
});

test('levels are a share of the capacity, and unknown when either is missing', () => {
  assert.equal(percentFull({ now: 320, full: 500 }, 'now', 'full'), '64%');
  assert.equal(percentFull({ now: 0, full: 500 }, 'now', 'full'), '0%');
  assert.equal(percentFull({ full: 500 }, 'now', 'full'), null);
  assert.equal(percentFull({ now: 1, full: 0 }, 'now', 'full'), null);
});

test('status codes read as words', () => assert.equal(statusLabel('UNDER_RENOVATION'), 'Under renovation'));
