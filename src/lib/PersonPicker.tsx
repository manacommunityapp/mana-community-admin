import { useState } from 'react';
import { Button, Input } from '@manacommunityapp/ui-kit';
import { errorText } from './FormDialog';

export interface Person { id: number; name: string; detail?: string }

/** Finds one person by name, flat or email. The form around it is not submitted by its search. */
export function PersonPicker({ label, find, value, onChange, nobody = 'Nobody found. Try another name.' }: {
  label: string; find(query: string): Promise<Person[]>; value: Person | null; onChange(person: Person | null): void; nobody?: string;
}) {
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<Person[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function search() {
    if (!query.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      setPeople(await find(query.trim()));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setBusy(false);
    }
  }

  if (value) return (
    <div className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
      <span><span className="font-medium">{value.name}</span>{value.detail ? <span className="block text-xs text-slate-500">{value.detail}</span> : null}</span>
      <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>Change</Button>
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input aria-label={label} placeholder={label} value={query} onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void search(); } }} />
        <Button type="button" variant="outline" disabled={busy || !query.trim()} onClick={() => void search()}>{busy ? 'Searching…' : 'Search'}</Button>
      </div>
      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      {people?.length === 0 ? <p className="text-sm text-slate-600">{nobody}</p> : null}
      {people?.length ? (
        <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border">
          {people.map((person) => (
            <li key={person.id}><button type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => { onChange(person); setPeople(null); }}>
              <span className="font-medium">{person.name}</span>{person.detail ? <span className="block text-xs text-slate-500">{person.detail}</span> : null}
            </button></li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
