import assert from 'node:assert/strict';
import { test } from 'node:test';
import { approvalEffect, decidedExpenses, rolesWithoutSpare, stepsRequest, waitingExpenses, whyNotMine, type WaitingRequest } from '../src/features/expenses/expenseApprovals.ts';

const request: WaitingRequest = { id: 1, entityType: 'EXPENSE', entityId: 9, currentStep: 1, totalSteps: 2, approverRole: 'TREASURER', submittedBy: 5, mayDecide: false };

test('only accounting expenses are listed, oldest first', () => {
  const rows = waitingExpenses([
    { ...request, id: 3, submittedAt: '2026-12-31T10:00:00' }, { ...request, id: 2, submittedAt: '2026-12-30T10:00:00' }, { ...request, id: 4, entityType: 'SOCIETY_EXPENSE' },
  ]);
  assert.deepEqual(rows.map((row) => row.id), [2, 3]);
});

test('the server says who may decide, and everyone else is told why not', () => {
  assert.equal(whyNotMine({ ...request, mayDecide: true }, 7, []), null);
  assert.match(whyNotMine(request, 5, ['TREASURER']) ?? '', /You recorded this/);
  assert.match(whyNotMine(request, 7, ['TREASURER']) ?? '', /earlier step/);
  assert.match(whyNotMine(request, 7, ['COMMUNITY_ADMIN']) ?? '', /Waiting for the treasurer/);
});

test('only the last step says the books change', () => {
  assert.match(approvalEffect(request), /step 1 of 2/);
  assert.match(approvalEffect({ ...request, currentStep: 2 }), /books/);
});

test('approvers are checked before they are saved', () => {
  const roles = [{ role: 'TREASURER', people: 1 }, { role: 'COMMUNITY_ADMIN', people: 2 }];
  assert.deepEqual(stepsRequest(['TREASURER', ''], ' ', roles), { steps: ['TREASURER'], autoApproveBelow: null });
  assert.equal(stepsRequest(['COMMUNITY_ADMIN', 'COMMUNITY_ADMIN'], '500', roles).autoApproveBelow, 500);
  assert.throws(() => stepsRequest([''], '', roles), /at least one/);
  assert.throws(() => stepsRequest(['TREASURER', 'TREASURER'], '', roles), /Not enough people/);
  assert.throws(() => stepsRequest(['TREASURER'], '0', roles), /more than zero/);
});

test('a role warns when its people could all be needed', () => {
  const roles = [{ role: 'TREASURER', people: 1 }, { role: 'COMMUNITY_ADMIN', people: 2 }];
  assert.deepEqual(rolesWithoutSpare(['TREASURER', 'COMMUNITY_ADMIN'], roles), ['TREASURER']);
  assert.deepEqual(rolesWithoutSpare(['COMMUNITY_ADMIN', 'COMMUNITY_ADMIN'], roles), ['COMMUNITY_ADMIN']);
  assert.deepEqual(rolesWithoutSpare([''], roles), []);
});

test('decided expenses leave out the waiting ones', () => {
  const row = (id: number, status: string) => ({ id, status, expenseNumber: `E${id}` });
  assert.deepEqual(decidedExpenses([row(1, 'APPROVED'), row(2, 'PENDING_APPROVAL'), row(3, 'REJECTED')]).map((e) => e.id), [3, 1]);
});
