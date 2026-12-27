/** Why a page inside this portal is closed. The shared message talks about the whole workspace, which is wrong for a single module. */
export function closedPageText(decision: { reason?: string; message?: string }): string {
  if (decision.reason === 'module_disabled') return 'This module is not switched on for your community. A platform administrator can switch it on.';
  if (decision.reason === 'role_or_permission_required') return 'Your account does not have permission to open this page. Ask an administrator for access.';
  return decision.message ?? 'This page is not available.';
}
