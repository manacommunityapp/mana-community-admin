import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, Modal, NotificationBanner } from '@manacommunityapp/ui-kit';

export function errorText(cause: unknown): string {
  return cause instanceof Error && cause.message ? cause.message : 'Something went wrong. Please try again.';
}

export const controlClass = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100';

export function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block text-sm ${className ?? ''}`}>
      <span className="font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange(checked: boolean): void; disabled?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

/** A form or a question with one action. It stays open, and says why, when the action fails. */
export function FormDialog({ title, description, action, danger, disabled, size = 'md', onClose, onSubmit, children }: {
  title: string; description?: string; action: string; danger?: boolean; disabled?: boolean; size?: 'md' | 'lg';
  onClose(): void; onSubmit(): Promise<void>; children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onSubmit();
    } catch (cause) {
      setError(errorText(cause));
      setBusy(false);
    }
  }

  return (
    <Modal open size={size} title={title} description={description} closeOnBackdropClick={false} onClose={() => { if (!busy) onClose(); }}>
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        {children}
        {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || disabled}>{busy ? 'Saving…' : action}</Button>
        </div>
      </form>
    </Modal>
  );
}
