/** The name accounting expenses go by in the server's approval steps. */
export const ACCOUNTING_EXPENSE = 'EXPENSE';
export const MOST_STEPS = 5;

export interface WaitingRequest {
  id: number;
  entityType: string;
  entityId: number;
  currentStep: number;
  totalSteps?: number | null;
  approverRole?: string | null;
  submittedBy?: number | null;
  submittedByName?: string | null;
  submittedAt?: string | null;
  amount?: number | null;
  remarks?: string | null;
  mayDecide?: boolean | null;
}

export interface AccountingExpense {
  id: number;
  expenseNumber: string;
  expenseDate?: string | null;
  expenseCategoryName?: string | null;
  description?: string | null;
  totalAmount?: number | null;
  status: string;
  approval?: { rejectionReason?: string | null } | null;
}

export interface ApprovalSteps {
  steps: string[];
  autoApproveBelow?: number | null;
  roles: Array<{ role: string; people: number }>;
  mayChange: boolean;
}

/** "COMMUNITY_ADMIN" becomes "community admin". */
export function roleName(role: string): string {
  return role.replace(/_/g, ' ').toLowerCase();
}

export function rupees(amount: number | null | undefined): string {
  return amount === null || amount === undefined ? 'Amount not given' : `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/** Only accounting expenses: approving another kind has other effects, such as billing every flat. Oldest first. */
export function waitingExpenses(requests: WaitingRequest[]): WaitingRequest[] {
  return requests.filter((request) => request.entityType === ACCOUNTING_EXPENSE)
    .sort((a, b) => String(a.submittedAt ?? '').localeCompare(String(b.submittedAt ?? '')) || a.id - b.id);
}

/** Decided ones, newest first. */
export function decidedExpenses(expenses: AccountingExpense[]): AccountingExpense[] {
  return expenses.filter((expense) => expense.status !== 'PENDING_APPROVAL' && expense.status !== 'DRAFT').sort((a, b) => b.id - a.id);
}

/** Why the person looking cannot decide this one, or null when they can. */
export function whyNotMine(request: WaitingRequest, viewerId: number, viewerRoles: string[]): string | null {
  if (request.mayDecide) return null;
  if (request.submittedBy === viewerId) return 'You recorded this, so somebody else has to decide it.';
  if (request.approverRole && viewerRoles.includes(request.approverRole)) return 'You already approved an earlier step, so somebody else has to decide this one.';
  return request.approverRole ? `Waiting for the ${roleName(request.approverRole)}.` : 'Waiting for an approver.';
}

/** What approving does next, so nobody posts to the books by surprise. */
export function approvalEffect(request: WaitingRequest): string {
  return request.totalSteps && request.currentStep < request.totalSteps
    ? `This is step ${request.currentStep} of ${request.totalSteps}. After you, the next approver decides.`
    : 'This is the last step. The expense is added to the society’s books.';
}

/** Roles with nobody to spare: when one of these people records an expense, too few are left to approve it. */
export function rolesWithoutSpare(steps: string[], roles: ApprovalSteps['roles']): string[] {
  const chosen = steps.filter(Boolean);
  return [...new Set(chosen)].filter((role) => (roles.find((item) => item.role === role)?.people ?? 0) <= chosen.filter((item) => item === role).length);
}

/** Checks the chosen approvers the way the server does and returns the request to send. */
export function stepsRequest(steps: string[], autoApproveBelow: string, roles: ApprovalSteps['roles']): { steps: string[]; autoApproveBelow: number | null } {
  const chosen = steps.filter(Boolean);
  if (chosen.length === 0) throw new Error('Choose at least one approver.');
  for (const role of new Set(chosen)) {
    const people = roles.find((item) => item.role === role)?.people ?? 0;
    if (people < chosen.filter((item) => item === role).length) throw new Error(`Not enough people are ${roleName(role)} for every step given to them.`);
  }
  const below = autoApproveBelow.trim() ? Number(autoApproveBelow) : null;
  if (below !== null && !(below > 0)) throw new Error('The amount approved without asking must be more than zero.');
  return { steps: chosen, autoApproveBelow: below };
}
