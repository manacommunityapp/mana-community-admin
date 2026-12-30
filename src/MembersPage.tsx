import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { createCommunityAdminApi, type CommunityMemberSummary } from '@manacommunityapp/api-sdk';
import { Button } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { SkeletonList, StatusPill } from './components/StitchUi';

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

  const loadMembers = useCallback(() => {
    let active = true;
    setLoading(true);
    setItems([]);
    setTotalElements(0);
    communityAdminApi
      .getMembers(communityId, { page, size: PAGE_SIZE, search })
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
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [communityId, page, search]);

  useEffect(() => {
    return loadMembers();
  }, [loadMembers]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setSearch(searchDraft.trim());
  }

  function clearFilters() {
    setSearchDraft('');
    setSearch('');
    setPage(0);
  }

  const startRow = totalElements === 0 ? 0 : page * PAGE_SIZE + 1;
  const endRow = Math.min(totalElements, page * PAGE_SIZE + items.length);

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      {/* Page Header */}
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="font-headline text-2xl font-semibold text-[#0D0D2B]">Members directory</h1>
          <p className="text-sm text-[#5B6084]">
            Search residents and verify unit assignments across {totalElements.toLocaleString('en-IN')} member{totalElements === 1 ? '' : 's'}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/kyc"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-[#DCE2F2] bg-white px-4 py-2 text-sm font-semibold text-[#0D0D2B] transition-colors hover:bg-[#F8FAFF]"
          >
            <span className="material-symbols-outlined text-[18px] text-[#4F46E5]" aria-hidden="true">
              verified_user
            </span>
            <span>KYC review</span>
          </Link>
        </div>
      </header>

      {/* Search Bar */}
      <section className="rounded-xl border border-[#DCE2F2] bg-white p-4">
        <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submitSearch}>
          <label className="flex flex-1 flex-col gap-1.5">
            <span className="text-xs font-semibold text-[#0D0D2B]">Search members</span>
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined pointer-events-none absolute left-3 text-[18px] text-[#5B6084]"
                aria-hidden="true"
              >
                search
              </span>
              <input
                id="member-search"
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Filter by name, email, unit, or phone"
                className="min-h-[40px] w-full rounded-lg border border-[#DCE2F2] bg-white py-2 pl-10 pr-3 text-sm text-[#0D0D2B] placeholder:text-[#5B6084] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]"
              />
            </div>
          </label>
          <div className="flex items-center gap-2">
            {search ? (
              <Button type="button" variant="outline" onClick={clearFilters}>
                Clear
              </Button>
            ) : null}
            <Button type="submit">Search members</Button>
          </div>
        </form>
      </section>

      {/* Error State */}
      {error ? (
        <section
          role="region"
          aria-label="Directory load error"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#DCE2F2] bg-[#FEF2F2] p-4 text-[#991B1B] lg:p-5"
        >
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined mt-0.5 text-[20px]" aria-hidden="true">
              error
            </span>
            <div>
              <h2 className="text-sm font-semibold">Unable to load members directory</h2>
              <p className="text-sm">{error}</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => loadMembers()}>
            Retry request
          </Button>
        </section>
      ) : null}

      {/* Loading / Empty / Table States */}
      {loading ? (
        <SkeletonList rows={6} label="Loading community members" />
      ) : items.length === 0 && !error ? (
        <section className="flex flex-col items-center gap-2 rounded-xl border border-[#DCE2F2] bg-white p-10 text-center">
          <span className="material-symbols-outlined text-[40px] text-[#5B6084]" aria-hidden="true">
            person_search
          </span>
          <h2 className="text-base font-semibold text-[#0D0D2B]">
            {search ? 'No members match your filters' : 'No members found'}
          </h2>
          <p className="max-w-md text-sm text-[#5B6084]">
            {search
              ? 'Try clearing your search query to view all residents in this community.'
              : 'No member records are available for this community.'}
          </p>
          {search ? (
            <Button variant="outline" className="mt-2" onClick={clearFilters}>
              Clear filters
            </Button>
          ) : null}
        </section>
      ) : !error ? (
        <section className="overflow-hidden rounded-xl border border-[#DCE2F2] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE2F2] px-5 py-3.5">
            <p className="text-sm text-[#0D0D2B] tabular-nums">
              Showing <strong>{startRow}–{endRow}</strong> of <strong>{totalElements.toLocaleString('en-IN')}</strong> members
            </p>
            <span className="text-xs text-[#5B6084]">Scroll horizontally on narrow screens</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead className="border-b border-[#DCE2F2] bg-[#F8FAFF]">
                <tr>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Member
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Unit / Residence
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Phone
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-xs font-semibold text-[#5B6084]">
                    Directory status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2F2]">
                {items.map((member) => {
                  const residence = [member.flatNo, member.block].filter(Boolean).join(' · ') || '—';
                  return (
                    <tr key={member.id} className="transition-colors hover:bg-[#F8FAFF]">
                      <td className="px-4 py-3">
                        <div className="flex flex-col">
                          <span className="text-sm font-semibold text-[#0D0D2B]">
                            {member.fullName || 'Unnamed member'}
                          </span>
                          <span className="text-xs text-[#5B6084]">{member.email || 'No email'}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#0D0D2B]">
                        {residence}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[#5B6084] tabular-nums">
                        {member.phone || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill tone="success">Active</StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 ? (
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE2F2] px-5 py-3.5">
              <span className="text-xs text-[#5B6084] tabular-nums">
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 0}
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page + 1 >= totalPages}
                  onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
                >
                  Next
                </Button>
              </div>
            </footer>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
