/** What the server sends and takes. The text of a notice is its `body`. */
export interface Notice {
  id: number; title: string; body: string; category?: string | null; priority?: string | null; targetAudience?: string | null; targetBlock?: string | null;
  pinned?: boolean; requiresAcknowledgement?: boolean; attachments?: string | null; expiresOn?: string | null; status?: string | null;
  authorId?: number | null; authorName?: string | null; createdAt?: string | null;
}

export const NOTICE_CATEGORIES = ['GENERAL', 'MAINTENANCE', 'SAFETY', 'EVENT', 'MEETING', 'RULE_CHANGE'];
export const NOTICE_AUDIENCES = [
  { value: 'ALL', label: 'Everyone' }, { value: 'OWNERS_ONLY', label: 'Owners' }, { value: 'TENANTS_ONLY', label: 'Tenants' },
  { value: 'COMMITTEE_ONLY', label: 'Committee' }, { value: 'BLOCK_SPECIFIC', label: 'One block' },
];

export function noticeDraft(notice?: Notice | null) {
  return {
    title: notice?.title ?? '', body: notice?.body ?? '', category: notice?.category ?? 'GENERAL', priority: notice?.priority ?? 'NORMAL',
    targetAudience: notice?.targetAudience ?? 'ALL', targetBlock: notice?.targetBlock ?? '', pinned: notice?.pinned ?? false,
    requiresAcknowledgement: notice?.requiresAcknowledgement ?? false, expiresOn: notice?.expiresOn?.slice(0, 10) ?? '',
  };
}
export type NoticeDraft = ReturnType<typeof noticeDraft>;

/** An edit replaces the whole notice, so its attachments go back with it. */
export function noticeRequest(draft: NoticeDraft, previous?: Notice | null): Record<string, unknown> {
  const title = draft.title.trim();
  const body = draft.body.trim();
  if (!title || !body) throw new Error('Enter a title and the text of the notice.');
  const block = draft.targetBlock.trim();
  if (draft.targetAudience === 'BLOCK_SPECIFIC' && !block) throw new Error('Enter the block this notice is for.');
  if (previous?.expiresOn && !draft.expiresOn) throw new Error('The last day can be changed but not emptied.');
  return {
    title, body, category: draft.category, priority: draft.priority, targetAudience: draft.targetAudience,
    targetBlock: draft.targetAudience === 'BLOCK_SPECIFIC' ? block : '', pinned: draft.pinned, requiresAcknowledgement: draft.requiresAcknowledgement,
    ...(previous?.attachments ? { attachments: previous.attachments } : {}), ...(draft.expiresOn ? { expiresOn: draft.expiresOn } : {}),
  };
}
