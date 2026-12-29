import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** Loads a list and keeps its error apart from "empty". `reload` runs quietly, so a table does not blink after a save. */
export function useList<T>(path: string) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setRows((await api.get<T[] | null>(path)) ?? []);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this list.');
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => { void reload(); }, [reload]);
  return { rows, loading, error, reload };
}
