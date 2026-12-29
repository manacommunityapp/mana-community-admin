import { useEffect, useState } from 'react';
import { createCommunityComplaintsApi, type CommunityComplaintSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import ComplaintDetail from './ComplaintDetail';

const complaintsApi = createCommunityComplaintsApi(api);
const PAGE_SIZE = 20;
const STATUSES = ['ALL', 'OPEN', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'REJECTED'] as const;
function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function ComplaintsPage({ userId }: { userId: number }) {
  const [items, setItems] = useState<CommunityComplaintSummary[]>([]);
  const [status, setStatus] = useState<string>('ALL');
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setItems([]);
    complaintsApi.getComplaints({ page, size: PAGE_SIZE, status })
      .then((result) => { if (active) { setItems(result.content); setTotalElements(result.totalElements); setTotalPages(result.totalPages); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load community complaints.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, status, revision]);

  const columns: DataTableColumn<CommunityComplaintSummary>[] = [
    { key: 'ticketNumber', header: 'Ticket', cell: (ticket) => <span className="font-medium">{ticket.ticketNumber}</span> },
    { key: 'subject', header: 'Subject', cell: (ticket) => ticket.subject },
    { key: 'category', header: 'Category', cell: (ticket) => ticket.category || '—' },
    { key: 'raisedBy', header: 'Raised by', cell: (ticket) => ticket.raisedByName || '—' },
    { key: 'assignee', header: 'Assigned to', cell: (ticket) => ticket.assignedToName || 'Unassigned' },
    { key: 'priority', header: 'Priority', cell: (ticket) => ticket.priority || '—' },
    { key: 'status', header: 'Status', cell: (ticket) => <Badge variant={ticket.slaStatus === 'BREACHED' ? 'danger' : 'default'}>{ticket.status}</Badge> },
    { key: 'createdAt', header: 'Created', cell: (ticket) => formatDate(ticket.createdAt) },
    { key: 'actions', header: 'Actions', cell: (ticket) => <Button size="sm" variant="outline" onClick={() => setSelectedId(ticket.id)}>View</Button> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Complaints" description={`${totalElements} ticket${totalElements === 1 ? '' : 's'} in the active community.`} />
      <label className="flex items-center gap-3 text-sm font-medium">Status
        <select className="rounded-lg border border-slate-300 bg-white px-3 py-2" value={status} onChange={(event) => { setPage(0); setStatus(event.target.value); }}>
          {STATUSES.map((value) => <option key={value} value={value}>{value === 'ALL' ? 'All statuses' : value.replaceAll('_', ' ')}</option>)}
        </select>
      </label>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community complaints" /></div> : <DataTable caption="Community complaints" columns={columns} rows={items} getRowId={(ticket) => ticket.id} emptyState={<EmptyState title="No complaints found" description="No tickets match this status for the active community." />} />}
      </CardContent></Card>
      {!loading && totalPages > 1 ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
        <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
        <Button variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}>Next</Button>
      </div> : null}
      {selectedId !== null ? <ComplaintDetail key={selectedId} id={selectedId} userId={userId} onClose={() => setSelectedId(null)} onUpdated={() => setRevision((value) => value + 1)} /> : null}
    </div>
  );
}
