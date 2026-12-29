import { useState } from 'react';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { CategoryDialog, ClosedDayDialog, FacilityDialog, PriceDialog, RuleDialog, SlotsDialog } from './features/facilities/FacilityDialogs';
import { describePrice, describeRule, priceKind, priceToggle, ruleKind, ruleToggle, type Category, type Facility, type Price, type Rule } from './features/facilities/facilityForms';
import { api } from './lib/api';
import { FormDialog, errorText } from './lib/FormDialog';
import { timeField } from './lib/formValues';
import { statusLabel } from './lib/statusLabel';
import { useList } from './lib/useList';

const BASE = '/resource-booking';
interface ClosedDay { id: number; resourceId?: number | null; date: string; reason?: string | null }
export interface FacilityRights { facilities: boolean; categories: boolean; prices: boolean; rules: boolean; closedDays: boolean }

type Tab = 'facilities' | 'categories' | 'prices' | 'rules' | 'closed';
type Dialog =
  | { kind: 'facility'; row: Facility | null } | { kind: 'category'; row: Category | null } | { kind: 'slots'; row: Facility }
  | { kind: 'price' } | { kind: 'rule' } | { kind: 'closed' }
  | { kind: 'remove'; path: string; name: string; note: string };

const TABS: { id: Tab; label: string; add: string; right: keyof FacilityRights }[] = [
  { id: 'facilities', label: 'Facilities', add: 'Add facility', right: 'facilities' },
  { id: 'categories', label: 'Categories', add: 'Add category', right: 'categories' },
  { id: 'prices', label: 'Prices', add: 'Add price', right: 'prices' },
  { id: 'rules', label: 'Booking rules', add: 'Add rule', right: 'rules' },
  { id: 'closed', label: 'Closed days', add: 'Add closed day', right: 'closedDays' },
];

function hours(facility: Facility): string {
  return facility.openTime || facility.closeTime ? `${timeField(facility.openTime) || '—'} – ${timeField(facility.closeTime) || '—'}` : '—';
}
function period(row: { validFrom?: string | null; validTo?: string | null }): string {
  if (!row.validFrom && !row.validTo) return 'Always';
  return `${row.validFrom ?? 'Any day'} to ${row.validTo ?? 'no end'}`;
}

export default function FacilitiesPage({ rights }: { rights: FacilityRights }) {
  const [tab, setTab] = useState<Tab>('facilities');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const facilities = useList<Facility>(`${BASE}/resources`);
  const allCategories = useList<Category>(`${BASE}/categories`);
  // A removed category stays on the server as inactive.
  const categories = { ...allCategories, rows: allCategories.rows.filter((category) => category.status !== 'INACTIVE') };
  const prices = useList<Price>(`${BASE}/pricing`);
  const rules = useList<Rule>(`${BASE}/rules`);
  const closed = useList<ClosedDay>(`${BASE}/blackout`);
  const lists = { facilities, categories, prices, rules, closed };
  const current = lists[tab];
  const meta = TABS.find((item) => item.id === tab)!;
  const editable = rights[meta.right];
  const nameOf = (id?: number | null) => facilities.rows.find((facility) => facility.id === id)?.name ?? '—';

  function saved(text: string) {
    setDialog(null);
    setProblem('');
    setMessage(text);
    void current.reload();
    if (tab === 'categories') void facilities.reload();
  }
  async function toggle(id: number, path: string, body: Record<string, unknown>, text: string) {
    setBusyId(id);
    setMessage('');
    setProblem('');
    try {
      await api.put(`${BASE}/${path}/${id}`, body);
      setMessage(text);
      await current.reload();
    } catch (cause) {
      setProblem(errorText(cause));
    } finally {
      setBusyId(null);
    }
  }
  function add() {
    setMessage('');
    if (tab === 'facilities') setDialog({ kind: 'facility', row: null });
    else if (tab === 'categories') setDialog({ kind: 'category', row: null });
    else setDialog({ kind: tab === 'prices' ? 'price' : tab === 'rules' ? 'rule' : 'closed' });
  }
  const remove = (path: string, name: string, note: string) => (
    <Button size="sm" variant="ghost" aria-label={`Remove ${name}`} onClick={() => setDialog({ kind: 'remove', path, name, note })}>Remove</Button>
  );

  const facilityColumns: DataTableColumn<Facility>[] = [
    { key: 'name', header: 'Facility', cell: (row) => <span className="font-medium">{row.name}</span> },
    { key: 'category', header: 'Category', cell: (row) => row.categoryName || '—' },
    { key: 'location', header: 'Location', cell: (row) => [row.building, row.floor, row.location].filter(Boolean).join(' · ') || '—' },
    { key: 'hours', header: 'Hours', cell: hours },
    { key: 'capacity', header: 'Capacity', cell: (row) => row.capacity ?? '—' },
    { key: 'bookings', header: 'Bookings', cell: (row) => `${row.activeBookings ?? 0} active / ${row.totalBookings ?? 0} total` },
    { key: 'status', header: 'Status', cell: (row) => (row.status ? <Badge>{statusLabel(row.status)}</Badge> : '—') },
    ...(rights.facilities ? [{ key: 'actions', header: 'Actions', cell: (row: Facility) => (
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" aria-label={`Edit ${row.name}`} onClick={() => setDialog({ kind: 'facility', row })}>Edit</Button>
        <Button size="sm" variant="outline" aria-label={`Booking times for ${row.name}`} onClick={() => setDialog({ kind: 'slots', row })}>Times</Button>
        {remove(`resources/${row.id}`, row.name, 'Residents can no longer book it. Bookings already made stay in the records.')}
      </div>) }] : []),
  ];
  const categoryColumns: DataTableColumn<Category>[] = [
    { key: 'name', header: 'Category', cell: (row) => <span className="font-medium">{row.name}</span> },
    { key: 'description', header: 'Description', cell: (row) => row.description || '—' },
    { key: 'count', header: 'Facilities', cell: (row) => row.resourceCount ?? '—' },
    ...(rights.categories ? [{ key: 'actions', header: 'Actions', cell: (row: Category) => (
      <div className="flex gap-1">
        <Button size="sm" variant="outline" aria-label={`Edit ${row.name}`} onClick={() => setDialog({ kind: 'category', row })}>Edit</Button>
        {remove(`categories/${row.id}`, row.name, 'Move its facilities to another category first.')}
      </div>) }] : []),
  ];
  const priceColumns: DataTableColumn<Price>[] = [
    { key: 'facility', header: 'Facility', cell: (row) => <span className="font-medium">{nameOf(row.resourceId)}</span> },
    { key: 'type', header: 'Price for', cell: (row) => priceKind(row.pricingType)?.label ?? statusLabel(row.pricingType) },
    { key: 'value', header: 'Amount', cell: describePrice },
    { key: 'hours', header: 'Hours', cell: (row) => (row.startTime && row.endTime ? `${timeField(row.startTime)} – ${timeField(row.endTime)}` : 'All') },
    { key: 'period', header: 'Applies', cell: period },
    { key: 'status', header: 'Status', cell: (row) => <Badge variant={row.isActive === false ? 'default' : 'success'}>{row.isActive === false ? 'Off' : 'On'}</Badge> },
    ...(rights.prices ? [{ key: 'actions', header: 'Actions', cell: (row: Price) => {
      const name = `${priceKind(row.pricingType)?.label ?? row.pricingType} for ${nameOf(row.resourceId)}`;
      return <div className="flex gap-1">
        <Button size="sm" variant="outline" disabled={busyId === row.id} aria-label={`Switch ${row.isActive === false ? 'on' : 'off'} ${name}`} onClick={() => void toggle(row.id, 'pricing', priceToggle(row), `The price was switched ${row.isActive === false ? 'on' : 'off'}.`)}>{row.isActive === false ? 'Switch on' : 'Switch off'}</Button>
        {remove(`pricing/${row.id}`, name, 'New bookings no longer use this price.')}
      </div>;
    } }] : []),
  ];
  const ruleColumns: DataTableColumn<Rule>[] = [
    { key: 'facility', header: 'Facility', cell: (row) => <span className="font-medium">{nameOf(row.resourceId)}</span> },
    { key: 'rule', header: 'Rule', cell: (row) => ruleKind(row.ruleType)?.label ?? statusLabel(row.ruleType) },
    { key: 'value', header: 'Setting', cell: describeRule },
    { key: 'period', header: 'Applies', cell: period },
    { key: 'note', header: 'Note', cell: (row) => row.description || '—' },
    { key: 'status', header: 'Status', cell: (row) => <Badge variant={row.isActive === false ? 'default' : 'success'}>{row.isActive === false ? 'Off' : 'On'}</Badge> },
    ...(rights.rules ? [{ key: 'actions', header: 'Actions', cell: (row: Rule) => {
      const name = `${ruleKind(row.ruleType)?.label ?? row.ruleType} for ${nameOf(row.resourceId)}`;
      return <div className="flex gap-1">
        <Button size="sm" variant="outline" disabled={busyId === row.id} aria-label={`Switch ${row.isActive === false ? 'on' : 'off'} ${name}`} onClick={() => void toggle(row.id, 'rules', ruleToggle(row), `The rule was switched ${row.isActive === false ? 'on' : 'off'}.`)}>{row.isActive === false ? 'Switch on' : 'Switch off'}</Button>
        {remove(`rules/${row.id}`, name, 'New bookings no longer follow this rule.')}
      </div>;
    } }] : []),
  ];
  const closedColumns: DataTableColumn<ClosedDay>[] = [
    { key: 'facility', header: 'Facility', cell: (row) => <span className="font-medium">{nameOf(row.resourceId)}</span> },
    { key: 'date', header: 'Day', cell: (row) => row.date },
    { key: 'reason', header: 'Reason', cell: (row) => row.reason || '—' },
    ...(rights.closedDays ? [{ key: 'actions', header: 'Actions', cell: (row: ClosedDay) => remove(`blackout/${row.id}`, `closed day ${row.date}`, 'Residents can book this day again.') }] : []),
  ];

  const noFacility = facilities.rows.length === 0 && ['prices', 'rules', 'closed'].includes(tab);
  const empty = (title: string, description: string) => <EmptyState title={title} description={description} />;
  return (
    <div className="space-y-5">
      <PageHeader title="Facilities" description="What residents can book, when, for how much and under which rules."
        actions={editable ? <Button size="sm" disabled={current.loading || noFacility} onClick={add}>{meta.add}</Button> : undefined} />
      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => <Button key={item.id} size="sm" variant={tab === item.id ? 'primary' : 'outline'} aria-pressed={tab === item.id} onClick={() => { setTab(item.id); setMessage(''); setProblem(''); }}>{item.label}</Button>)}
      </div>
      {message ? <NotificationBanner variant="success">{message}</NotificationBanner> : null}
      {problem || current.error ? <NotificationBanner variant="error">{problem || current.error}</NotificationBanner> : null}
      {tab === 'facilities' && rights.facilities && !categories.loading && !categories.error && categories.rows.length === 0 ? <NotificationBanner>Add a category first. Every facility belongs to one.</NotificationBanner> : null}
      <Card><CardContent className="p-0">
        {current.loading ? <div className="grid min-h-40 place-items-center"><Spinner label={`Loading ${meta.label.toLowerCase()}`} /></div>
          : current.error ? null
          : tab === 'facilities' ? <DataTable caption="Community facilities" columns={facilityColumns} rows={facilities.rows} getRowId={(row) => row.id} emptyState={empty('No facilities yet', 'Facilities you add here can be booked by residents.')} />
          : tab === 'categories' ? <DataTable caption="Facility categories" columns={categoryColumns} rows={categories.rows} getRowId={(row) => row.id} emptyState={empty('No categories yet', 'Categories group facilities, such as Sports or Halls.')} />
          : tab === 'prices' ? <DataTable caption="Facility prices" columns={priceColumns} rows={prices.rows} getRowId={(row) => row.id} emptyState={empty('No prices yet', noFacility ? 'Add a facility first.' : 'Without a price, bookings are free.')} />
          : tab === 'rules' ? <DataTable caption="Booking rules" columns={ruleColumns} rows={rules.rows} getRowId={(row) => row.id} emptyState={empty('No booking rules yet', noFacility ? 'Add a facility first.' : 'Every resident can book under the facility settings.')} />
          : <DataTable caption="Closed days" columns={closedColumns} rows={closed.rows} getRowId={(row) => row.id} emptyState={empty('No closed days', noFacility ? 'Add a facility first.' : 'Facilities are open on all their usual days.')} />}
      </CardContent></Card>

      {dialog?.kind === 'facility' ? <FacilityDialog facility={dialog.row} categories={categories.rows} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'category' ? <CategoryDialog category={dialog.row} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'slots' ? <SlotsDialog facility={dialog.row} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'price' ? <PriceDialog facilities={facilities.rows} prices={prices.rows} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'rule' ? <RuleDialog facilities={facilities.rows} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'closed' ? <ClosedDayDialog facilities={facilities.rows} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.kind === 'remove' ? (
        <FormDialog danger title={`Remove ${dialog.name}?`} action="Remove" onClose={() => setDialog(null)}
          onSubmit={async () => { await api.delete(`${BASE}/${dialog.path}`); saved(`${dialog.name} was removed.`); }}>
          <p className="text-sm">{dialog.note}</p>
        </FormDialog>
      ) : null}
    </div>
  );
}
