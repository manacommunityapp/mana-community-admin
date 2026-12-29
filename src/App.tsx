import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { evaluatePortalAccess, getPortalAccessRule, hasAnyRole, type AccessSubject, type PortalAccessRule } from '@manacommunityapp/auth-sdk';
import { MANAGE_TICKETS, VIEW_ADMIN, VIEW_EVENTS, VIEW_FINANCE, VIEW_RESOURCE_BOOKING } from '@manacommunityapp/types';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, createMyAccessApi, ManaApiError, type CommunityRoleContext, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, AuthPanel, Badge, Button, Card, CardContent, MyAccessView, NotificationBanner, PageHeader, Spinner, StatCard, UserProfileMenu } from '@manacommunityapp/ui-kit';
import { api, onUnauthorized } from './lib/api';
import { closedPageText } from './lib/moduleAccess';
import MembersPage from './MembersPage';
import AccessControlPage from './AccessControlPage';
import EventsPage from './EventsPage';
import FacilitiesPage from './FacilitiesPage';
import ComplaintsPage from './ComplaintsPage';
import FinancePage from './FinancePage';
import ReportsPage from './ReportsPage';
import BookingApprovalsPage from './BookingApprovalsPage';
import AnalyticsPage from './AnalyticsPage';
import WorkforcePage from './WorkforcePage';
import NoticesPage from './NoticesPage';
import SocietyDuesPage from './features/dues/SocietyDuesPage';
import ParkingSlotsPage from './features/parking/ParkingSlotsPage';
import GovernancePage from './GovernancePage';
import KycReviewPage from './KycReviewPage';
import ProcurementPage from './ProcurementPage';
import CrmPipelinePage from './crm/CrmPipelinePage';
import CrmLeadsPage from './crm/CrmLeadsPage';
import CrmLeadDetailPage from './crm/CrmLeadDetailPage';
import CrmAnalyticsPage from './crm/CrmAnalyticsPage';
import CrmLeaderboardPage from './crm/CrmLeaderboardPage';
import CrmBrokersPage from './crm/CrmBrokersPage';
import CrmApprovalsPage from './crm/CrmApprovalsPage';
import CrmDripAndCampaignsPage from './crm/CrmDripAndCampaignsPage';
import CrmReportsPage from './crm/CrmReportsPage';
import CrmIntegrationsPage from './crm/CrmIntegrationsPage';
import CrmRealEstatePage from './crm/CrmRealEstatePage';
import CrmWorkflowsPage from './crm/CrmWorkflowsPage';
import CposPropertiesPage from './CposPropertiesPage';
import CommunityEnterpriseOpsPage from './CommunityEnterpriseOpsPage';
import AcademyGovernancePage from './AcademyGovernancePage';
import WellnessAdminPage from './WellnessAdminPage';
import CommunityFinanceErpPage from './features/admin/CommunityFinanceErpPage';
import CommunityMaintenancePage from './features/admin/CommunityMaintenancePage';
import CommunityGovernanceExtPage from './features/admin/CommunityGovernanceExtPage';
import CommunityAccessModerationPage from './features/admin/CommunityAccessModerationPage';
import CommunityEventAdminPage from './features/admin/CommunityEventAdminPage';
import CommunityAdminOpsExtPage, { type AdminOpsExtTab } from './features/admin/CommunityAdminOpsExtPage';
import './index.css';

const auth = createAuthApi(api);
const myAccess = createMyAccessApi(api);
const communityAdminRule = { ...getPortalAccessRule('community-admin'), requireCommunity: true, allowSuperAdmin: false };
const membersAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_ADMIN], anyModules: ['ADMIN_HUB'] };
const academyAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_ADMIN], anyModules: ['ACADEMY', 'ADMIN_HUB'] };
const eventsAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_EVENTS], anyModules: ['EVENTS'] };
const facilitiesAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_RESOURCE_BOOKING], anyModules: ['BOOKINGS'] };
const bookingApprovalsRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: ['Manage Resources'], anyModules: ['BOOKINGS'] };
const complaintsAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [MANAGE_TICKETS], anyModules: ['HELPDESK'] };
const financeAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_FINANCE], anyModules: ['FINANCE_MGMT'] };
const reportsAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_ADMIN], anyModules: ['FINANCE_MGMT'] };

type Session =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'community-choice'; user: StoredUser; communities: CommunityRoleContext[] }
  | { status: 'unassigned'; user: StoredUser }
  | { status: 'ready'; user: StoredUser }
  | { status: 'error'; message: string };

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function MembersRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={membersAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying member directory access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Member directory unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <MembersPage communityId={user.communityId!} />
    </PortalAccessProvider>
  );
}
function EventsRouteGate({ user }: { user: StoredUser }) {
  const canManage = hasAnyRole(user.role, user.roles, ['ADMIN', 'COMMUNITY_ADMIN', 'EVENT_ADMIN', 'EVENTS_ADMIN', 'SUPER_ADMIN'])
    || (user.permissions?.some((permission) => ['Create Event', 'Create/Edit Event Schedule', 'Manage Event Dashboard'].includes(permission)) ?? false);
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={eventsAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying event schedule access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Events unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <EventsPage canManage={canManage} />
    </PortalAccessProvider>
  );
}

function FacilitiesRouteGate({ user }: { user: StoredUser }) {
  const may = (permission: string) => user.permissions?.includes(permission) ?? false;
  const rights = {
    facilities: may('Manage Resources'), categories: may('Manage Resource Categories'), prices: may('Manage Pricing'),
    rules: may('Manage Booking Rules'), closedDays: may('Manage Maintenance'),
  };
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={facilitiesAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying facilities access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Facilities unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <FacilitiesPage rights={rights} />
    </PortalAccessProvider>
  );
}

function BookingApprovalsRouteGate({ user }: { user: StoredUser }) {
  return <PortalAccessProvider
    portal="community-admin"
    subject={user}
    rule={bookingApprovalsRule}
    fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying booking access" /></div>}
    denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Facility bookings unavailable" description={closedPageText(decision)} /></CardContent></Card>}
  >
    <BookingApprovalsPage canApprove={user.permissions?.includes('Approve Bookings') ?? false} />
  </PortalAccessProvider>;
}

function ComplaintsRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={complaintsAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying complaints access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Complaints unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <ComplaintsPage userId={Number(user.userId)} />
    </PortalAccessProvider>
  );
}

function FinanceRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={financeAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying finance access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Finance unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <FinancePage />
    </PortalAccessProvider>
  );
}

// The server keeps the bills of the whole community to these roles.
const DUES_ROLES = ['ADMIN', 'COMMUNITY_ADMIN', 'ADMIN_HUB_ADMIN', 'COMMUNITY_MGMT_ADMIN', 'FINANCE_MGMT_ADMIN', 'FINANCE_MANAGER', 'ESTATE_MANAGER'];
const PARKING_ROLES = ['ADMIN', 'COMMUNITY_ADMIN'];
function managesDues(user: StoredUser) { return hasAnyRole(user.role, user.roles, DUES_ROLES); }
function managesParking(user: StoredUser) { return hasAnyRole(user.role, user.roles, PARKING_ROLES) || (user.permissions?.includes('Manage Parking') ?? false); }

function SocietyDuesRouteGate({ user }: { user: StoredUser }) {
  if (!managesDues(user)) return <Card><CardContent className="p-6"><PageHeader title="Society dues unavailable" description="Only administrators and finance staff can open the bills of the whole community." /></CardContent></Card>;
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={financeAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying finance access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Society dues unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <SocietyDuesPage />
    </PortalAccessProvider>
  );
}

function ReportsRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={reportsAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying reports access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Reports unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <ReportsPage />
    </PortalAccessProvider>
  );
}

function ProcurementRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={membersAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying procurement hub access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Procurement Hub unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <ProcurementPage />
    </PortalAccessProvider>
  );
}

function CrmRouteGate({ user, children }: { user: StoredUser; children: React.ReactNode }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={membersAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying CPOS CRM access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="CPOS CRM unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      {children}
    </PortalAccessProvider>
  );
}

function AcademyRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={academyAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying Community Academy governance access" /></div>}
      denied={(decision) => <Card><CardContent className="p-6"><PageHeader title="Community Academy unavailable" description={closedPageText(decision)} /></CardContent></Card>}
    >
      <AcademyGovernancePage />
    </PortalAccessProvider>
  );
}

/** The server lets only administrators manage roles. For a platform administrator it edits the shared templates instead, in the Super Admin portal. */
function managesRoles(user: StoredUser): boolean {
  return hasAnyRole(user.role, user.roles, ['ADMIN', 'COMMUNITY_ADMIN']) && !hasAnyRole(user.role, user.roles, ['SUPER_ADMIN']);
}

function AdminWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeItemId = location.pathname.startsWith('/analytics')
    ? 'analytics'
    : location.pathname.startsWith('/cpos/crm')
      ? 'cpos-crm'
      : location.pathname === '/cpos/properties' || location.pathname === '/cpos/leases'
        ? 'cpos-properties'
        : location.pathname === '/enterprise-ops' || location.pathname === '/iot-ops' || location.pathname === '/adtech' || location.pathname === '/accounting'
          ? 'enterprise-ops'
          : location.pathname.startsWith('/wellness-basket') ? 'wellness-basket' : location.pathname.startsWith('/academy') ? 'academy' : location.pathname === '/finance-erp' ? 'finance-erp' : location.pathname === '/maintenance' ? 'maintenance' : location.pathname === '/governance-ext' ? 'governance-ext' : location.pathname === '/access-control' ? 'access-control' : location.pathname === '/access-moderation' ? 'access-moderation' : location.pathname === '/event-admin' ? 'event-admin' : location.pathname === '/event-budgets' ? 'event-budgets' : location.pathname === '/tournament-budgets' ? 'tournament-budgets' : location.pathname === '/brs' ? 'brs' : location.pathname === '/inventory' ? 'inventory' : location.pathname === '/email-gallery' ? 'email-gallery' : location.pathname === '/members' ? 'members' : location.pathname === '/notices' ? 'notices' : location.pathname === '/governance' ? 'governance' : location.pathname === '/kyc' ? 'kyc' : location.pathname === '/events' ? 'events' : location.pathname === '/facilities' ? 'facilities' : location.pathname === '/facility-bookings' ? 'facility-bookings' : location.pathname === '/complaints' ? 'complaints' : location.pathname === '/finance' ? 'finance' : location.pathname === '/society-dues' ? 'society-dues' : location.pathname === '/parking-slots' ? 'parking-slots' : location.pathname === '/reports' ? 'reports' : location.pathname === '/workforce' ? 'workforce' : location.pathname === '/procurement' ? 'procurement' : 'overview';
  const subject: AccessSubject = user;
  const canOpen = (rule: PortalAccessRule) => evaluatePortalAccess('community-admin', subject, rule).allowed;
  const navGroups = [
    { id: 'workspace', title: 'Workspace', items: [{ id: 'overview', label: 'Overview', href: '/' }] },
    { id: 'community-admin', title: 'Community administration', items: ([
      { id: 'analytics', label: 'Analytics', href: '/analytics' },
      { id: 'members', label: 'Members', href: '/members', rule: membersAccessRule },
      ...(managesRoles(user) ? [{ id: 'access-control', label: 'Roles & permissions', href: '/access-control' }] : []),
      { id: 'access-moderation', label: 'Approvals, Roles & Bulk', href: '/access-moderation' },
      { id: 'notices', label: 'Announcements', href: '/notices' },
      { id: 'governance', label: 'Governance & Voting', href: '/governance' },
      { id: 'governance-ext', label: 'Elections, Bylaws & Polls', href: '/governance-ext' },
      { id: 'kyc', label: 'KYC Review', href: '/kyc' },
      { id: 'finance', label: 'Finance', href: '/finance', rule: financeAccessRule },
      ...(managesDues(user) ? [{ id: 'society-dues', label: 'Society dues', href: '/society-dues', rule: financeAccessRule }] : []),
      { id: 'finance-erp', label: 'Finance ERP & TDS', href: '/finance-erp' },
      { id: 'brs', label: 'Bank Recon (BRS)', href: '/brs', rule: financeAccessRule },
      { id: 'maintenance', label: 'Assets, DG, Water & AMC', href: '/maintenance' },
      { id: 'inventory', label: 'Inventory', href: '/inventory', rule: membersAccessRule },
      { id: 'events', label: 'Events', href: '/events', rule: eventsAccessRule },
      { id: 'event-admin', label: 'Event Venues & Tasks', href: '/event-admin' },
      { id: 'event-budgets', label: 'Event Budgets', href: '/event-budgets', rule: eventsAccessRule },
      { id: 'tournament-budgets', label: 'Tournament Budgets', href: '/tournament-budgets', rule: eventsAccessRule },
      { id: 'email-gallery', label: 'Email Templates', href: '/email-gallery', rule: membersAccessRule },
      { id: 'facilities', label: 'Facilities', href: '/facilities', rule: facilitiesAccessRule },
      { id: 'facility-bookings', label: 'Facility bookings', href: '/facility-bookings', rule: bookingApprovalsRule },
      ...(managesParking(user) ? [{ id: 'parking-slots', label: 'Parking slots', href: '/parking-slots' }] : []),
      { id: 'complaints', label: 'Complaints', href: '/complaints', rule: complaintsAccessRule },
      { id: 'reports', label: 'Reports', href: '/reports', rule: reportsAccessRule },
      { id: 'workforce', label: 'Staff & Workforce', href: '/workforce' },
      { id: 'procurement', label: 'Procurement Hub', href: '/procurement', rule: membersAccessRule },
      { id: 'academy', label: 'Community Academy', href: '/academy', rule: academyAccessRule },
      { id: 'cpos-crm', label: 'Property CRM', href: '/cpos/crm', rule: membersAccessRule },
      { id: 'cpos-properties', label: 'CPOS Properties & Leases', href: '/cpos/properties', rule: membersAccessRule },
      { id: 'enterprise-ops', label: 'IoT, AdTech & Accounting', href: '/enterprise-ops', rule: membersAccessRule },
      { id: 'wellness-basket', label: 'Wellness Basket', href: '/wellness-basket' },
    ] as { id: string; label: string; href: string; rule?: PortalAccessRule }[]).filter((item) => !item.rule || canOpen(item.rule)) },
  ];
  const shortcuts = [
    { label: 'Analytics', href: '/analytics', rule: communityAdminRule },
    { label: 'Members', href: '/members', rule: membersAccessRule },
    { label: 'Announcements', href: '/notices', rule: communityAdminRule },
    { label: 'Governance & Voting', href: '/governance', rule: communityAdminRule },
    { label: 'KYC Review', href: '/kyc', rule: membersAccessRule },
    { label: 'Events', href: '/events', rule: eventsAccessRule },
    { label: 'Facilities', href: '/facilities', rule: facilitiesAccessRule },
    { label: 'Facility bookings', href: '/facility-bookings', rule: bookingApprovalsRule },
    { label: 'Complaints', href: '/complaints', rule: complaintsAccessRule },
    { label: 'Finance', href: '/finance', rule: financeAccessRule },
    ...(managesDues(user) ? [{ label: 'Society dues', href: '/society-dues', rule: financeAccessRule }] : []),
    { label: 'Reports', href: '/reports', rule: reportsAccessRule },
    { label: 'Staff & Workforce', href: '/workforce', rule: membersAccessRule },
    { label: 'Procurement Hub', href: '/procurement', rule: membersAccessRule },
    { label: 'Community Academy', href: '/academy', rule: academyAccessRule },
    { label: 'Property CRM', href: '/cpos/crm', rule: membersAccessRule },
    { label: 'CPOS Properties & Leases', href: '/cpos/properties', rule: membersAccessRule },
    { label: 'IoT, AdTech & Accounting', href: '/enterprise-ops', rule: membersAccessRule },
    { label: 'Wellness Basket', href: '/wellness-basket', rule: communityAdminRule },
  ].filter((item) => canOpen(item.rule));

  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={subject}
      rule={communityAdminRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying community administrator access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Community admin workspace unavailable" description={decision.message} />{decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}<Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
    >
      <AppShell
        brand={<span className="font-bold tracking-tight text-white">Mana</span>}
        portalName="Community Admin"
        sidebarVariant="brand"
        activeItemId={activeItemId}
        navGroups={navGroups}
        onNavigate={(item) => { if (item.href) navigate(item.href); }}
        headerActions={<Badge variant="success">{user.communityName || 'Community #' + user.communityId}</Badge>}
        userMenu={
          <UserProfileMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel={user.role || 'Community Admin'}
            contextLabel={user.communityName || 'Community #' + user.communityId}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        <Routes>
          <Route path="/" element={(
            <div className="space-y-6">
              <PageHeader title="Community administration" description="Your administrator workspace is scoped to the selected community." />
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard label="Workspace" value="Community Admin" />
                <StatCard label="Community" value={user.communityName || '#' + user.communityId} />
                <StatCard label="Account" value={user.status || 'Active'} />
                <StatCard label="Access" value="Verified" />
              </div>
              <Card><CardContent className="space-y-2 p-6">
                <h2 className="font-semibold">Community workflows</h2>
                <p className="text-sm text-slate-600">Open the directories and work queues available to your account in this community. Finance and reports require their own module and account permissions.</p>
                {shortcuts.length ? <nav aria-label="Community administration shortcuts" className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-3">{shortcuts.map((item) => <a key={item.href} href={item.href} className="rounded-lg border border-slate-200 p-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50">{item.label}</a>)}</nav> : <p className="pt-3 text-sm text-slate-600">No workflows are currently available. Ask your community administrator to review your permissions and enabled modules.</p>}
              </CardContent></Card>
            </div>
          )} />
          <Route path="/members" element={<MembersRouteGate user={user} />} />
          {managesRoles(user) ? <Route path="/access-control" element={<AccessControlPage />} /> : null}
          <Route path="/access-moderation" element={<CommunityAccessModerationPage />} />
          <Route path="/notices" element={<NoticesPage userId={Number(user.userId)} />} />
          <Route path="/governance" element={<GovernancePage />} />
          <Route path="/kyc" element={<KycReviewPage />} />
          <Route path="/events" element={<EventsRouteGate user={user} />} />
          <Route path="/event-admin" element={<CommunityEventAdminPage />} />
          <Route path="/event-budgets" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'event-budgets' as AdminOpsExtTab} />} />
          <Route path="/tournament-budgets" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'tournament-budgets' as AdminOpsExtTab} />} />
          <Route path="/brs" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'brs' as AdminOpsExtTab} />} />
          <Route path="/inventory" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'inventory' as AdminOpsExtTab} />} />
          <Route path="/email-gallery" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'email-gallery' as AdminOpsExtTab} />} />
          <Route path="/facilities" element={<FacilitiesRouteGate user={user} />} />
          <Route path="/facility-bookings" element={<BookingApprovalsRouteGate user={user} />} />
          <Route path="/complaints" element={<ComplaintsRouteGate user={user} />} />
          <Route path="/society-dues" element={<SocietyDuesRouteGate user={user} />} />
          <Route path="/parking-slots" element={managesParking(user)
            ? <ParkingSlotsPage communityId={user.communityId!} />
            : <Card><CardContent className="p-6"><PageHeader title="Parking slots unavailable" description="Your account does not have permission to manage parking. Ask an administrator for access." /></CardContent></Card>} />
          <Route path="/finance" element={<FinanceRouteGate user={user} />} />
          <Route path="/finance-erp" element={<CommunityFinanceErpPage canManageBillingRuns={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} />} />
          <Route path="/maintenance" element={<CommunityMaintenancePage />} />
          <Route path="/governance-ext" element={<CommunityGovernanceExtPage />} />
          <Route path="/community-access" element={<CommunityAccessModerationPage />} />
          <Route path="/reports" element={<ReportsRouteGate user={user} />} />
          <Route path="/workforce" element={<WorkforcePage />} />
          <Route path="/procurement" element={<ProcurementRouteGate user={user} />} />
          <Route path="/academy" element={<AcademyRouteGate user={user} />} />
          <Route path="/academy/admin" element={<AcademyRouteGate user={user} />} />
          <Route path="/cpos/crm" element={<CrmRouteGate user={user}><CrmPipelinePage /></CrmRouteGate>} />
          <Route path="/cpos/crm/leads" element={<CrmRouteGate user={user}><CrmLeadsPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/leads/:id" element={<CrmRouteGate user={user}><CrmLeadDetailPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/analytics" element={<CrmRouteGate user={user}><CrmAnalyticsPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/leaderboard" element={<CrmRouteGate user={user}><CrmLeaderboardPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/brokers" element={<CrmRouteGate user={user}><CrmBrokersPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/approvals" element={<CrmRouteGate user={user}><CrmApprovalsPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/drip" element={<CrmRouteGate user={user}><CrmDripAndCampaignsPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/reports" element={<CrmRouteGate user={user}><CrmReportsPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/integrations" element={<CrmRouteGate user={user}><CrmIntegrationsPage /></CrmRouteGate>} />
          <Route path="/cpos/crm/real-estate" element={<CrmRouteGate user={user}><CrmRealEstatePage /></CrmRouteGate>} />
          <Route path="/cpos/crm/workflows" element={<CrmRouteGate user={user}><CrmWorkflowsPage /></CrmRouteGate>} />
          <Route path="/cpos/properties" element={<CrmRouteGate user={user}><CposPropertiesPage /></CrmRouteGate>} />
          <Route path="/cpos/leases" element={<CrmRouteGate user={user}><CposPropertiesPage /></CrmRouteGate>} />
          <Route path="/enterprise-ops" element={<CrmRouteGate user={user}><CommunityEnterpriseOpsPage communityId={user.communityId ?? 1} canPublishTaxRules={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} /></CrmRouteGate>} />
          <Route path="/iot-ops" element={<CrmRouteGate user={user}><CommunityEnterpriseOpsPage communityId={user.communityId ?? 1} canPublishTaxRules={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} /></CrmRouteGate>} />
          <Route path="/adtech" element={<CrmRouteGate user={user}><CommunityEnterpriseOpsPage communityId={user.communityId ?? 1} canPublishTaxRules={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} /></CrmRouteGate>} />
          <Route path="/accounting" element={<CrmRouteGate user={user}><CommunityEnterpriseOpsPage communityId={user.communityId ?? 1} canPublishTaxRules={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} /></CrmRouteGate>} />
          <Route path="/wellness-basket" element={<WellnessAdminPage canTriggerOrders={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} />} />
          <Route path="/wellness-basket/admin" element={<WellnessAdminPage canTriggerOrders={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/analytics/:module" element={<AnalyticsPage />} />
          <Route path="/analytics/:module/:page" element={<AnalyticsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [selectedCommunity, setSelectedCommunity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    sessionStatusRef.current = session.status;
  }, [session.status]);

  useEffect(() => {
    return onUnauthorized(() => {
      if (sessionStatusRef.current !== 'ready' && sessionStatusRef.current !== 'community-choice' && sessionStatusRef.current !== 'unassigned') return;
      sessionStatusRef.current = 'signed-out';
      setSessionNotice('Your session expired. Please sign in again.');
      setSession({ status: 'signed-out' });
    });
  }, []);

  async function establishSession(user: StoredUser) {
    if (user.communityId !== undefined && user.communityId !== null) {
      setSession({ status: 'ready', user });
      return;
    }
    const { communities } = await auth.myCommunities();
    if (communities.length === 1) {
      await auth.switchCommunity(communities[0].communityId);
      setSession({ status: 'ready', user: await auth.getMe() });
    } else if (communities.length > 1) {
      setSession({ status: 'community-choice', user, communities });
      setSelectedCommunity(String(communities[0].communityId));
    } else {
      setSession({ status: 'unassigned', user });
    }
  }

  useEffect(() => {
    let active = true;
    auth.getMe()
      .then(async (user) => { if (active) await establishSession(user); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: messageOf(cause) });
      });
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await auth.login({ identifier: identifier.trim(), password });
      setPassword('');
      await establishSession(await auth.getMe());
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleCommunitySelect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCommunity) return;
    setBusy(true);
    setError('');
    try {
      await auth.switchCommunity(Number(selectedCommunity));
      await establishSession(await auth.getMe());
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* clear the local view even if the server session has expired */ }
    setSessionNotice('');
    setSession({ status: 'signed-out' });
    setBusy(false);
  }

  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;

  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;

  if (session.status === 'signed-out') {
    return (
      <AuthPanel
        title="Sign in to Mana"
        description="Use your Mana account to open the community administrator workspace."
        auth={auth}
        notice={sessionNotice || undefined}
        onAuthenticated={async () => {
          setSessionNotice('');
          await establishSession(await auth.getMe());
        }}
      />
    );
  }

  if (session.status === 'community-choice') return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6"><Card className="w-full"><CardContent className="space-y-5 p-6">
    <PageHeader title="Choose a community" description="Your account has access to more than one community workspace." />
    <form className="space-y-4" onSubmit={handleCommunitySelect}>
      <label className="block space-y-1.5 text-sm font-medium">Community<select className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={selectedCommunity} onChange={(event) => setSelectedCommunity(event.target.value)}>{session.communities.map((community) => <option key={community.communityId} value={community.communityId}>{community.communityName || 'Community ' + community.communityId}</option>)}</select></label>
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <Button type="submit" disabled={busy}>{busy ? 'Opening…' : 'Open community'}</Button>
    </form>
  </CardContent></Card></main>;

  if (session.status === 'unassigned') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="No community workspace found" description={'Signed in as ' + (session.user.fullName || session.user.email || session.user.userId) + '. Ask a community administrator to add this account, then try again.'} /><Button variant="outline" onClick={handleLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>;

  return <BrowserRouter><AdminWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} /></BrowserRouter>;
}
