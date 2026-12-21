import { useEffect, useState, type FormEvent } from 'react';
import { createCommunityAdminApi, type CommunityMemberSummary } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, DataTable, EmptyState, Input, PageHeader, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const communityAdminApi = createCommunityAdminApi(api);
const PAGE_SIZE = 20;

export default function MembersPage({ communityId }: { communityId: number }) {
  const [items, setItems] = useState<CommunityMemberSummary[]>([]);
  const [searchDraft, setSearchDraft] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setItems([]);
    setTotalElements(0);
    communityAdminApi.getMembers(communityId, { page, size: PAGE_SIZE, search })
      .then((result) => {
        if (!active) return;
        setItems(result.content);
        setTotalElements(result.totalElements);
        setTotalPages(result.totalPages);
        setError('');
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load community members.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [communityId, page, search]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setSearch(searchDraft.trim());
  }

  const columns: DataTableColumn<CommunityMemberSummary>[] = [
    { key: 'fullName', header: 'Member', cell: (member) => <span className="font-medium">{member.fullName || 'Unnamed member'}</span> },
    { key: 'email', header: 'Email', cell: (member) => member.email || '—' },
    { key: 'phone', header: 'Phone', cell: (member) => member.phone || '—' },
    { key: 'residence', header: 'Residence', cell: (member) => [member.flatNo, member.block].filter(Boolean).join(' · ') || '—' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Members" description={`${totalElements} member${totalElements === 1 ? '' : 's'} in this community.`} />
      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitSearch}>
        <label className="sr-only" htmlFor="member-search">Search community members</label>
        <Input id="member-search" value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search by name, email, or phone" />
        <Button type="submit">Search members</Button>
      </form>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        <DataTable
          caption="Community member directory"
          columns={columns}
          rows={items}
          getRowId={(member) => member.id}
          loading={loading}
          emptyState={<EmptyState title="No members found" description={search ? 'Try a different search.' : 'No member records are available for this community.'} />}
        />
      </CardContent></Card>
      {!loading && totalPages > 1 ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
        <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
        <Button variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}>Next</Button>
      </div> : null}
    </div>
  );
}