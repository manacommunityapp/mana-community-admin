import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeRule, emptyPrice, emptyRule, facilityDraft, facilityRequest, priceRequest, priceToggle, ruleRequest, ruleToggle, slotsRequest } from '../src/features/facilities/facilityForms.ts';

const pool = { id: 4, name: 'Pool', categoryId: 2, capacity: 20, openTime: '06:00:00', closeTime: '21:00:00', bookingDurationMinutes: 60, approvalRequired: true };

test('a facility goes out with its numbers, and empty ones are left out', () => {
  const body = facilityRequest({ ...facilityDraft(), name: ' Pool ', categoryId: '2', capacity: '20', openTime: '06:00', closeTime: '21:00' });
  assert.deepEqual([body.name, body.categoryId, body.capacity, body.openTime], ['Pool', 2, 20, '06:00']);
  assert.equal('advanceBookingDays' in body, false);
});

test('an edit starts from the saved values', () => {
  const draft = facilityDraft(pool);
  assert.deepEqual([draft.openTime, draft.capacity, draft.approvalRequired], ['06:00', '20', true]);
  assert.equal(facilityRequest(draft, pool).capacity, 20);
});

test('emptying a saved number is refused, because the server would keep the old one', () => {
  assert.throws(() => facilityRequest({ ...facilityDraft(pool), capacity: '' }, pool), /Capacity is set to 20/);
  assert.throws(() => facilityRequest({ ...facilityDraft(pool), closeTime: '' }, pool), /Closing time/);
});

test('a facility needs a name, a category and hours in order', () => {
  assert.throws(() => facilityRequest(facilityDraft()), /Enter a name/);
  assert.throws(() => facilityRequest({ ...facilityDraft(), name: 'Gym' }), /category/);
  assert.throws(() => facilityRequest({ ...facilityDraft(pool), closeTime: '05:00' }, pool), /after opening/);
  assert.throws(() => facilityRequest({ ...facilityDraft(pool), capacity: '2.5' }, pool), /whole number/);
});

test('an hourly price is an amount and an extra is a percentage', () => {
  assert.deepEqual(priceRequest({ ...emptyPrice, resourceId: '4', value: '1,250.50' }), { resourceId: 4, pricingType: 'BASE_HOURLY', amount: 1250.5, description: 'Price per hour', isActive: true });
  assert.equal(priceRequest({ ...emptyPrice, resourceId: '4', pricingType: 'WEEKEND', value: '20' }).percentage, 20);
  assert.throws(() => priceRequest({ ...emptyPrice, resourceId: '4', pricingType: 'TAX', value: '118' }), /above 100/);
  assert.throws(() => priceRequest({ ...emptyPrice, resourceId: '4', value: '0' }), /above 0/);
});

test('peak and festival prices need their times and days', () => {
  assert.throws(() => priceRequest({ ...emptyPrice, resourceId: '4', pricingType: 'PEAK_HOUR', value: '10' }), /peak hours/);
  assert.throws(() => priceRequest({ ...emptyPrice, resourceId: '4', pricingType: 'FESTIVAL', value: '10' }), /festival/);
});

test('a second hourly price for the same facility is refused while the first is on', () => {
  const first = { id: 1, resourceId: 4, pricingType: 'BASE_HOURLY', amount: 100, isActive: true };
  const draft = { ...emptyPrice, resourceId: '4', value: '200' };
  assert.throws(() => priceRequest(draft, [first]), /already has a price per hour/);
  assert.equal(priceRequest(draft, [{ ...first, isActive: false }]).amount, 200);
  assert.equal(priceRequest({ ...draft, resourceId: '5' }, [first]).amount, 200);
});

test('rules carry the values the server reads', () => {
  const rule = (patch: Partial<typeof emptyRule>) => ruleRequest({ ...emptyRule, resourceId: '4', ...patch });
  assert.equal(rule({ ruleType: 'TIME_RESTRICTION', from: '06:00', to: '22:00' }).ruleValue, '06:00-22:00');
  assert.equal(rule({ ruleType: 'WEEKEND_RULE', closed: true }).ruleValue, 'closed');
  assert.equal(rule({ ruleType: 'WEEKDAY_RULE', value: '1.5' }).ruleValue, '1.5');
  assert.equal(rule({ ruleType: 'GUESTS_ALLOWED', value: '0' }).ruleValue, '0');
  assert.equal(rule({ ruleType: 'RECURRING_RULE', value: '0' }).ruleValue, 'closed');
  const age = rule({ ruleType: 'AGE_RESTRICTION', value: '18', operator: '<=' });
  assert.deepEqual([age.ruleValue, age.ruleOperator], ['18', '<=']);
  assert.throws(() => rule({ ruleType: 'FESTIVAL_RULE', closed: true }), /first and last day/);
  assert.throws(() => rule({ ruleType: 'DEPOSIT_REQUIRED', value: '' }), /deposit/);
});

test('switching off keeps the rest of the rule and the price', () => {
  const rule = { id: 1, ruleType: 'AGE_RESTRICTION', ruleValue: '18', ruleOperator: '>=', description: 'x', isActive: true };
  assert.deepEqual([ruleToggle(rule).isActive, ruleToggle(rule).ruleValue, ruleToggle({ ...rule, isActive: false }).isActive], [false, '18', true]);
  assert.deepEqual(priceToggle({ id: 1, pricingType: 'TAX', percentage: 18, description: 'GST', isActive: true }), { pricingType: 'TAX', description: 'GST', dayOfWeek: undefined, isActive: false });
  assert.equal(describeRule(rule), '18 and over');
});

test('booking times that clash are named', () => {
  const morning = { dayOfWeek: '', startTime: '06:00', endTime: '08:00' };
  assert.deepEqual(slotsRequest([{ ...morning, label: ' Early ' }]), [{ dayOfWeek: null, startTime: '06:00', endTime: '08:00', label: 'Early' }]);
  assert.throws(() => slotsRequest([morning, { dayOfWeek: 'MONDAY', startTime: '07:00', endTime: '09:00' }]), /07:00–09:00 overlaps 06:00–08:00/);
  assert.equal(slotsRequest([{ ...morning, dayOfWeek: 'MONDAY' }, { ...morning, dayOfWeek: 'TUESDAY' }, { ...morning, startTime: '08:00', endTime: '09:00' }]).length, 3);
  assert.throws(() => slotsRequest([{ ...morning, endTime: '06:00' }]), /end after its start/);
});
