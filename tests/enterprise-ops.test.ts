import assert from 'node:assert/strict';
import { test } from 'node:test';
import { financialYear, gstPercent, localIsoDate } from '../src/lib/enterpriseOps.ts';

test('financial year changes on 1 April', () => {
  assert.equal(financialYear('2027-03-31'), '2026-27');
  assert.equal(financialYear('2027-04-01'), '2027-28');
  assert.equal(financialYear('2099-04-01'), '2099-00');
});

test('GST rate is shown only when the rule has one', () => {
  assert.equal(gstPercent({ ruleSpec: { gstRateBps: 1800 } }), '18%');
  assert.equal(gstPercent({ ruleSpec: { gstRateBps: 250 } }), '2.5%');
  assert.equal(gstPercent({ ruleSpec: null }), null);
});

test('dates use the local calendar day', () => {
  assert.equal(localIsoDate(new Date(2027, 0, 1, 0, 30)), '2027-01-01');
});
