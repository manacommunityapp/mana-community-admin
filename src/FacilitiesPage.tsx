import { useEffect, useState } from 'react';
import { createCommunityFacilitiesApi, type CommunityFacilitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const facilitiesApi = createCommunityFacilitiesApi(api);
function hours(facility: CommunityFacilitySummary): string {
  if (!facility.openTime && !facility.closeTime) return '—';
  return `${facility.openTime || '—'} – ${facility.closeTime || '—'}`;
}

export default function FacilitiesPage() {
  const [facilities, setFacilities] = useState<CommunityFacilitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    facilitiesApi.getFacilities()
      .then((result) => { if (active) { setFacilities(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load community facilities.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const columns: DataTableColumn<CommunityFacilitySummary>[] = [
    { key: 'name', header: 'Facility', cell: (facility) => <span className="font-medium">{facility.name}</span> },
    { key: 'category', header: 'Category', cell: (facility) => facility.categoryName || '—' },
    { key: 'location', header: 'Location', cell: (facility) => [facility.building, facility.floor, facility.location].filter(Boolean).join(' · ') || '—' },
    { key: 'hours', header: 'Hours', cell: (facility) => hours(facility) },
    { key: 'capacity', header: 'Capacity', cell: (facility) => facility.capacity ?? '—' },
    { key: 'bookings', header: 'Bookings', cell: (facility) => `${facility.activeBookings ?? 0} active / ${facility.totalBookings ?? 0} total` },
    { key: 'status', header: 'Status', cell: (facility) => facility.status ? <Badge>{facility.status}</Badge> : '—' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Facilities" description="Facilities and amenities available in your active community." />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading community facilities" /></div> : <DataTable caption="Community facilities" columns={columns} rows={facilities} getRowId={(facility) => facility.id} emptyState={<EmptyState title="No facilities found" description="No active facilities are available for this community." />} />}
      </CardContent></Card>
    </div>
  );
}
