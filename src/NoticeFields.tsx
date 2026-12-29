import { Check, Field, controlClass } from './lib/FormDialog';
import { NOTICE_AUDIENCES, NOTICE_CATEGORIES, type NoticeDraft } from './lib/notices';
import { statusLabel } from './lib/statusLabel';

export default function NoticeFields({ draft, onChange }: { draft: NoticeDraft; onChange(patch: Partial<NoticeDraft>): void }) {
  return <>
    <Field label="Title"><input required className={controlClass} value={draft.title} onChange={(event) => onChange({ title: event.target.value })} /></Field>
    <Field label="Text"><textarea required rows={4} className={controlClass} value={draft.body} onChange={(event) => onChange({ body: event.target.value })} /></Field>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label="Category"><select className={controlClass} value={draft.category} onChange={(event) => onChange({ category: event.target.value })}>{NOTICE_CATEGORIES.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></Field>
      <Field label="Priority"><select className={controlClass} value={draft.priority} onChange={(event) => onChange({ priority: event.target.value })}>{['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></Field>
      <Field label="For"><select className={controlClass} value={draft.targetAudience} onChange={(event) => onChange({ targetAudience: event.target.value })}>{NOTICE_AUDIENCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
      <Field label="Last day (optional)"><input type="date" className={controlClass} value={draft.expiresOn} onChange={(event) => onChange({ expiresOn: event.target.value })} /></Field>
      {draft.targetAudience === 'BLOCK_SPECIFIC' ? <Field label="Block"><input className={controlClass} value={draft.targetBlock} onChange={(event) => onChange({ targetBlock: event.target.value })} /></Field> : null}
    </div>
    <div className="flex flex-wrap gap-4">
      <Check label="Pin to the top" checked={draft.pinned} onChange={(pinned) => onChange({ pinned })} />
      <Check label="Ask residents to confirm they read it" checked={draft.requiresAcknowledgement} onChange={(requiresAcknowledgement) => onChange({ requiresAcknowledgement })} />
    </div>
  </>;
}
