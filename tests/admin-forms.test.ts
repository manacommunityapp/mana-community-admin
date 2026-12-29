import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chargesDraft, dueStatus, filterDues, generateMessage, generateRequest, paymentRequest, scheduleRequest } from '../src/features/dues/duesForms.ts';
import { filterSlots, slotRequest } from '../src/features/parking/parkingForms.ts';
import { eventDraft, eventRequest, isUpcoming } from '../src/lib/eventForms.ts';
import { noticeDraft, noticeRequest } from '../src/lib/notices.ts';
import { takesTickets } from '../src/lib/ticketStaff.ts';

const event = { ...eventDraft(), title: 'Diwali', startDate: '2027-01-10' };

test('a free event goes out without a price to pay', () => {
  const body = eventRequest({ ...event, capacity: '50' }, 'PUBLISHED');
  assert.deepEqual([body.title, body.price, body.capacity, body.maxAttendees, body.status], ['Diwali', 0, 50, 50, 'PUBLISHED']);
  assert.equal('status' in eventRequest(event, null), false);
});

test('event dates, times and prices are checked first', () => {
  assert.throws(() => eventRequest({ ...event, endDate: '2027-01-09' }, null), /last day/);
  assert.throws(() => eventRequest({ ...event, startTime: '10:00', endTime: '09:00' }, null), /end time/);
  assert.equal(eventRequest({ ...event, endDate: '2027-01-11', startTime: '10:00', endTime: '09:00' }, null).endTime, '09:00');
  assert.throws(() => eventRequest({ ...event, registrationDeadline: '2027-01-11' }, null), /register/);
  assert.throws(() => eventRequest({ ...event, priceType: 'PAID' }, null), /price above 0/);
  assert.throws(() => eventRequest(event, null, { id: 1, title: 'x', startDate: '2027-01-10', capacity: 30 }), /Places are set to 30/);
});

test('a long event stays under upcoming until its last day', () => {
  const long = { id: 1, title: 'x', startDate: '2027-01-01', endDate: '2027-01-05' };
  assert.deepEqual([isUpcoming(long, '2027-01-05'), isUpcoming(long, '2027-01-06')], [true, false]);
});

test('bills need a month and at least one charge', () => {
  const draft = { ...chargesDraft(), flatRate: '2,500' };
  assert.deepEqual(generateRequest(draft, '2027-01', ' '), { month: '2027-01', maintenancePerSqft: 0, flatRate: 2500, sinkingFund: 0, waterCharges: 0, parkingCharges: 0, applyGst: true, dueDays: 15, includeVacantFlats: false, vacantFlatsPayerEmail: null });
  assert.throws(() => generateRequest(chargesDraft(), '2027-01', ''), /at least one charge/);
  assert.throws(() => generateRequest(draft, '', ''), /month/);
  assert.throws(() => generateRequest({ ...draft, includeVacantFlats: true }, '2027-01', ''), /vacant/);
  assert.equal(scheduleRequest(draft, '28', false).enabled, false);
  assert.throws(() => scheduleRequest(draft, '29', true), /between 1 and 28/);
});

test('the result of making bills says what is missing', () => {
  assert.equal(generateMessage({ generated: 1, failed: 0, status: 'SUCCESS' }, '2027-01').text, '1 bill made for 2027-01.');
  assert.match(generateMessage({ status: 'ALREADY_GENERATED' }, '2027-01').text, /already exist/);
  const partial = generateMessage({ generated: 3, failed: 2, status: 'PARTIAL', unbilledFlats: ['A-1'] }, '2027-01');
  assert.equal(partial.variant, 'warning');
  assert.match(partial.text, /2 failed.*No bill for A-1/);
});

test('a payment cannot be more than what is left', () => {
  const due = { id: 1, amount: 3000, paidAmount: 1000, dueDate: '2027-01-15', status: 'PENDING' };
  assert.deepEqual(paymentRequest(due, '1500', 'CASH'), { paymentMode: 'CASH', amount: 1500 });
  assert.throws(() => paymentRequest(due, '2500', 'CASH'), /2,000/);
  assert.deepEqual([dueStatus(due, '2027-01-15'), dueStatus(due, '2027-01-16'), dueStatus({ ...due, outstanding: 0 }, '2027-02-01')], ['PARTIAL', 'OVERDUE', 'PAID']);
  assert.equal(filterDues([{ ...due, unitNumber: 'A-101' }], 'OVERDUE', 'a-1', '2027-02-01').length, 1);
  assert.equal(filterDues([{ ...due, unitNumber: 'A-101' }], 'PAID', '', '2027-02-01').length, 0);
});

test('a notice carries its text as the body and keeps its attachments', () => {
  const body = noticeRequest({ ...noticeDraft(), title: ' Water ', body: 'Off at 5' }, { id: 1, title: '', body: '', attachments: '[1]' });
  assert.deepEqual([body.title, body.body, body.attachments, 'content' in body], ['Water', 'Off at 5', '[1]', false]);
  assert.throws(() => noticeRequest({ ...noticeDraft(), title: 'a', body: 'b', targetAudience: 'BLOCK_SPECIFIC' }), /block/);
  assert.throws(() => noticeRequest(noticeDraft()), /title/);
});

test('parking slots are found by person or plate', () => {
  const slots = [{ id: 1, slotNumber: 'B1', status: 'OCCUPIED', assignedToName: 'Asha', vehicleNumberPlate: 'TS09' }, { id: 2, slotNumber: 'B2', status: 'AVAILABLE' }];
  assert.deepEqual(filterSlots(slots, 'ALL', 'ts0').map((slot) => slot.id), [1]);
  assert.deepEqual(filterSlots(slots, 'AVAILABLE', '').map((slot) => slot.id), [2]);
  assert.throws(() => slotRequest({ slotNumber: ' ', zone: '', floor: '', slotType: 'OPEN', notes: '' }), /slot number/);
});

test('tickets go to staff only', () => {
  assert.equal(takesTickets({ roles: ['MEMBER', 'USER'] }), false);
  assert.equal(takesTickets({ roles: ['USER', 'ROLE_COMMUNITY_ADMIN'] }), true);
});
