import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { evaluatePortalAccess, getPortalAccessRule, hasAnyRole, type AccessSubject, type PortalAccessRule } from '@manacommunityapp/auth-sdk';
import { MANAGE_TICKETS, VIEW_ADMIN, VIEW_EVENTS, VIEW_FINANCE, VIEW_RESOURCE_BOOKING } from '@manacommunityapp/types';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import {
  createAuthApi,
  createMyAccessApi,
  createNodApi,
  listPortalNodModules,
  ManaApiError,
  NOD_PORTAL_PROFILES,
  resolveNodModuleContext,
  type CommunityRoleContext,
  type StoredUser,
} from '@manacommunityapp/api-sdk';
import { AuthPanel, Button, Card, CardContent, MyAccessView, NodModuleDrawerButton, NotificationBanner, PageHeader, Spinner, UserProfileMenu } from '@manacommunityapp/ui-kit';

const nodApi = createNodApi({ portal: 'community-admin' });
const nodProfile = NOD_PORTAL_PROFILES['community-admin'];
const nodModules = [...listPortalNodModules('community-admin')];
import { api, onUnauthorized } from './lib/api';
import { closedPageText } from './lib/moduleAccess';
import { AdminShell, type AdminNavGroup } from './components/AdminShell';
import OverviewDashboard, { type OverviewShortcut } from './OverviewDashboard';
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
import ExpenseApprovalsPage from './features/expenses/ExpenseApprovalsPage';
import CommunityMaintenancePage from './features/admin/CommunityMaintenancePage';
import CommunityGovernanceExtPage from './features/admin/CommunityGovernanceExtPage';
import CommunityAccessModerationPage from './features/admin/CommunityAccessModerationPage';
import CommunityEventAdminPage from './features/admin/CommunityEventAdminPage';
import CommunityAdminOpsExtPage, { type AdminOpsExtTab } from './features/admin/CommunityAdminOpsExtPage';
import RetailPosPage from './RetailPosPage';
import RestaurantOpsPage from './RestaurantOpsPage';
import './index.css';

const auth = createAuthApi(api);
const myAccess = createMyAccessApi(api);
const communityAdminRule = { ...getPortalAccessRule('community-admin'), requireCommunity: true, allowSuperAdmin: false };
const membersAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_ADMIN], anyModules: ['ADMIN_HUB'] };
const retailAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: [], anyPermissions: [VIEW_ADMIN], anyModules: [] };
const restaurantAccessRule: PortalAccessRule = { ...communityAdminRule, anyRoles: ['ADMIN', 'COMMUNITY_ADMIN', 'FOOD_ADMIN'], anyPermissions: ['Manage Food Restaurants', 'View Food Restaurants', 'Manage Food Menu', 'View Food Menu', 'Manage Food Orders', 'View Food Orders'], anyModules: [] };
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

function AccessDeniedState({
  title,
  description,
  extra,
}: {
  title: string;
  description: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center gap-4 rounded-xl border border-[#DCE2F2] bg-white p-8 text-center">
      <span className="material-symbols-outlined text-[40px] text-[#DC2626]" aria-hidden="true">
        lock
      </span>
      <div className="space-y-1">
        <h1 className="font-headline text-lg font-semibold text-[#0D0D2B]">{title}</h1>
        <p className="text-sm text-[#5B6084]">{description}</p>
      </div>
      {extra}
      <Link
        to="/"
        className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#4338CA]"
      >
        Return to overview
      </Link>
    </div>
  );
}

function MembersRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={membersAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying member directory access" /></div>}
      denied={(decision) => <AccessDeniedState title="Member directory unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="Events unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="Facilities unavailable" description={closedPageText(decision)} />}
    >
      <FacilitiesPage rights={rights} />
    </PortalAccessProvider>
  );
}

function BookingApprovalsRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={bookingApprovalsRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying booking access" /></div>}
      denied={(decision) => <AccessDeniedState title="Facility bookings unavailable" description={closedPageText(decision)} />}
    >
      <BookingApprovalsPage canApprove={user.permissions?.includes('Approve Bookings') ?? false} />
    </PortalAccessProvider>
  );
}

function ComplaintsRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={complaintsAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying complaints access" /></div>}
      denied={(decision) => <AccessDeniedState title="Complaints unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="Finance unavailable" description={closedPageText(decision)} />}
    >
      <FinancePage />
    </PortalAccessProvider>
  );
}

function RetailPosRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={retailAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying retail register access" /></div>}
      denied={(decision) => <AccessDeniedState title="Retail POS unavailable" description={closedPageText(decision)} />}
    >
      <RetailPosPage />
    </PortalAccessProvider>
  );
}

function RestaurantOpsRouteGate({ user }: { user: StoredUser }) {
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={restaurantAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying restaurant operations access" /></div>}
      denied={(decision) => <AccessDeniedState title="Restaurant operations unavailable" description={closedPageText(decision)} />}
    >
      <RestaurantOpsPage />
    </PortalAccessProvider>
  );
}

// The server keeps the bills of the whole community to these roles.
const DUES_ROLES = ['ADMIN', 'COMMUNITY_ADMIN', 'ADMIN_HUB_ADMIN', 'COMMUNITY_MGMT_ADMIN', 'FINANCE_MGMT_ADMIN', 'FINANCE_MANAGER', 'ESTATE_MANAGER'];
const PARKING_ROLES = ['ADMIN', 'COMMUNITY_ADMIN'];
function managesDues(user: StoredUser) { return hasAnyRole(user.role, user.roles, DUES_ROLES); }
function managesParking(user: StoredUser) { return hasAnyRole(user.role, user.roles, PARKING_ROLES) || (user.permissions?.includes('Manage Parking') ?? false); }

function SocietyDuesRouteGate({ user }: { user: StoredUser }) {
  if (!managesDues(user)) {
    return (
      <AccessDeniedState
        title="Society dues unavailable"
        description="Only administrators and finance staff can open the bills of the whole community."
      />
    );
  }
  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={user}
      rule={financeAccessRule}
      fallback={<div className="grid min-h-64 place-items-center"><Spinner label="Verifying finance access" /></div>}
      denied={(decision) => <AccessDeniedState title="Society dues unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="Reports unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="Procurement Hub unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="CPOS CRM unavailable" description={closedPageText(decision)} />}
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
      denied={(decision) => <AccessDeniedState title="Community Academy unavailable" description={closedPageText(decision)} />}
    >
      <AcademyGovernancePage />
    </PortalAccessProvider>
  );
}

/** The server lets only administrators manage roles. For a platform administrator it edits the shared templates instead, in the Super Admin portal. */
function managesRoles(user: StoredUser): boolean {
  return hasAnyRole(user.role, user.roles, ['ADMIN', 'COMMUNITY_ADMIN']) && !hasAnyRole(user.role, user.roles, ['SUPER_ADMIN']);
}

type GatedNavItem = { id: string; label: string; href: string; icon: string; rule?: PortalAccessRule };

function AdminWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const activeItemId = location.pathname === '/retail-pos'
    ? 'retail-pos'
    : location.pathname === '/restaurant-ops'
      ? 'restaurant-ops'
    : location.pathname.startsWith('/analytics')
    ? 'analytics'
    : location.pathname.startsWith('/cpos/crm')
      ? 'cpos-crm'
      : location.pathname === '/cpos/properties' || location.pathname === '/cpos/leases'
        ? 'cpos-properties'
        : location.pathname === '/enterprise-ops' || location.pathname === '/iot-ops' || location.pathname === '/adtech' || location.pathname === '/accounting'
          ? 'enterprise-ops'
          : location.pathname.startsWith('/wellness-basket') ? 'wellness-basket' : location.pathname.startsWith('/academy') ? 'academy' : location.pathname === '/finance-erp' ? 'finance-erp' : location.pathname === '/expense-approvals' ? 'expense-approvals' : location.pathname === '/maintenance' ? 'maintenance' : location.pathname === '/governance-ext' ? 'governance-ext' : location.pathname === '/access-control' ? 'access-control' : location.pathname === '/access-moderation' ? 'access-moderation' : location.pathname === '/event-admin' ? 'event-admin' : location.pathname === '/event-budgets' ? 'event-budgets' : location.pathname === '/tournament-budgets' ? 'tournament-budgets' : location.pathname === '/brs' ? 'brs' : location.pathname === '/inventory' ? 'inventory' : location.pathname === '/email-gallery' ? 'email-gallery' : location.pathname === '/members' ? 'members' : location.pathname === '/notices' ? 'notices' : location.pathname === '/governance' ? 'governance' : location.pathname === '/kyc' ? 'kyc' : location.pathname === '/events' ? 'events' : location.pathname === '/facilities' ? 'facilities' : location.pathname === '/facility-bookings' ? 'facility-bookings' : location.pathname === '/complaints' ? 'complaints' : location.pathname === '/finance' ? 'finance' : location.pathname === '/society-dues' ? 'society-dues' : location.pathname === '/parking-slots' ? 'parking-slots' : location.pathname === '/reports' ? 'reports' : location.pathname === '/workforce' ? 'workforce' : location.pathname === '/procurement' ? 'procurement' : 'overview';

  const subject: AccessSubject = user;
  const canOpen = (rule: PortalAccessRule) => evaluatePortalAccess('community-admin', subject, rule).allowed;
  const filterItems = (items: GatedNavItem[]) =>
    items.filter((item) => !item.rule || canOpen(item.rule)).map(({ rule: _rule, ...item }) => item);

  const navGroups: AdminNavGroup[] = [
    {
      id: 'workspace',
      title: 'Workspace',
      defaultOpen: true,
      items: filterItems([
        { id: 'overview', label: 'Overview', href: '/', icon: 'dashboard' },
        { id: 'analytics', label: 'Analytics', href: '/analytics', icon: 'analytics' },
      ]),
    },
    {
      id: 'community-admin',
      title: 'Community administration',
      defaultOpen: true,
      items: filterItems([
        { id: 'members', label: 'Members', href: '/members', icon: 'group', rule: membersAccessRule },
        ...(managesRoles(user) ? [{ id: 'access-control', label: 'Roles & permissions', href: '/access-control', icon: 'admin_panel_settings' }] : []),
        { id: 'access-moderation', label: 'Approvals & moderation', href: '/access-moderation', icon: 'how_to_reg' },
        { id: 'notices', label: 'Announcements', href: '/notices', icon: 'campaign' },
        { id: 'governance', label: 'Governance & voting', href: '/governance', icon: 'how_to_vote' },
        { id: 'governance-ext', label: 'Elections, bylaws & polls', href: '/governance-ext', icon: 'ballot' },
        { id: 'kyc', label: 'KYC review', href: '/kyc', icon: 'verified_user' },
      ]),
    },
    {
      id: 'events-facilities',
      title: 'Events & facilities',
      items: filterItems([
        { id: 'events', label: 'Events', href: '/events', icon: 'event', rule: eventsAccessRule },
        { id: 'event-admin', label: 'Event venues & tasks', href: '/event-admin', icon: 'stadium' },
        { id: 'event-budgets', label: 'Event budgets', href: '/event-budgets', icon: 'request_quote', rule: eventsAccessRule },
        { id: 'tournament-budgets', label: 'Tournament budgets', href: '/tournament-budgets', icon: 'emoji_events', rule: eventsAccessRule },
        { id: 'facilities', label: 'Facilities', href: '/facilities', icon: 'meeting_room', rule: facilitiesAccessRule },
        { id: 'facility-bookings', label: 'Facility bookings', href: '/facility-bookings', icon: 'calendar_month', rule: bookingApprovalsRule },
        ...(managesParking(user) ? [{ id: 'parking-slots', label: 'Parking slots', href: '/parking-slots', icon: 'local_parking' }] : []),
      ]),
    },
    {
      id: 'helpdesk-workforce',
      title: 'Helpdesk & workforce',
      items: filterItems([
        { id: 'complaints', label: 'Complaints', href: '/complaints', icon: 'support_agent', rule: complaintsAccessRule },
        { id: 'workforce', label: 'Staff & workforce', href: '/workforce', icon: 'badge' },
      ]),
    },
    {
      id: 'finance-ops',
      title: 'Finance & operations',
      items: filterItems([
        { id: 'finance', label: 'Finance dashboard', href: '/finance', icon: 'account_balance', rule: financeAccessRule },
        { id: 'retail-pos', label: 'Retail POS', href: '/retail-pos', icon: 'point_of_sale', rule: retailAccessRule },
        { id: 'restaurant-ops', label: 'Restaurant operations', href: '/restaurant-ops', icon: 'restaurant', rule: restaurantAccessRule },
        ...(managesDues(user) ? [{ id: 'society-dues', label: 'Society dues', href: '/society-dues', icon: 'receipt_long', rule: financeAccessRule }] : []),
        { id: 'finance-erp', label: 'Finance ERP & TDS', href: '/finance-erp', icon: 'account_balance_wallet' },
        { id: 'expense-approvals', label: 'Expense approvals', href: '/expense-approvals', icon: 'task_alt' },
        { id: 'brs', label: 'Bank recon (BRS)', href: '/brs', icon: 'sync_alt', rule: financeAccessRule },
        { id: 'reports', label: 'Reports', href: '/reports', icon: 'summarize', rule: reportsAccessRule },
        { id: 'procurement', label: 'Procurement hub', href: '/procurement', icon: 'shopping_cart', rule: membersAccessRule },
        { id: 'maintenance', label: 'Maintenance & AMC', href: '/maintenance', icon: 'build' },
        { id: 'inventory', label: 'Inventory', href: '/inventory', icon: 'inventory_2', rule: membersAccessRule },
        { id: 'email-gallery', label: 'Email templates', href: '/email-gallery', icon: 'mail', rule: membersAccessRule },
      ]),
    },
    {
      id: 'property-enterprise',
      title: 'Property & enterprise',
      items: filterItems([
        { id: 'cpos-crm', label: 'Property CRM', href: '/cpos/crm', icon: 'real_estate_agent', rule: membersAccessRule },
        { id: 'cpos-properties', label: 'CPOS properties & leases', href: '/cpos/properties', icon: 'domain', rule: membersAccessRule },
        { id: 'enterprise-ops', label: 'IoT, AdTech & accounting', href: '/enterprise-ops', icon: 'hub', rule: membersAccessRule },
      ]),
    },
    {
      id: 'other-services',
      title: 'Other services',
      items: filterItems([
        { id: 'academy', label: 'Community Academy', href: '/academy', icon: 'school', rule: academyAccessRule },
        { id: 'wellness-basket', label: 'Wellness Basket', href: '/wellness-basket', icon: 'spa' },
      ]),
    },
  ].filter((group) => group.items.length > 0);

  const shortcuts: OverviewShortcut[] = ([
    { label: 'Members & KYC review', href: '/members', description: 'Manage resident profiles, tenant onboarding, and directory search.', rule: membersAccessRule },
    { label: 'Complaints queue', href: '/complaints', description: 'Triage open tickets, monitor SLA deadlines, and reply to residents.', rule: complaintsAccessRule },
    { label: 'Facility bookings', href: '/facility-bookings', description: 'Review pending reservations for clubhouse halls, suites, and courts.', rule: bookingApprovalsRule },
    { label: 'Finance & reports', href: '/finance', description: 'Track receivables aging, billing runs, BRS reconciliation, and expenditure.', rule: financeAccessRule },
    { label: 'Procurement hub', href: '/procurement', description: 'Compare vendor quotes, issue purchase orders, and verify goods receipts.', rule: membersAccessRule },
    { label: 'Property CRM pipeline', href: '/cpos/crm', description: 'Follow up on buyer and tenant leads, site visits, and broker approvals.', rule: membersAccessRule },
    { label: 'Announcements', href: '/notices', description: 'Publish circulars, statutory notices, and pinned community broadcasts.', rule: communityAdminRule },
    { label: 'Governance & voting', href: '/governance', description: 'Coordinate RWA proposals, AGM meetings, elections, and resident polls.', rule: communityAdminRule },
    { label: 'Maintenance & AMC', href: '/maintenance', description: 'Monitor DG sets, water tanks, preventive asset checks, and vendor AMCs.', rule: communityAdminRule },
    { label: 'Society dues', href: '/society-dues', description: 'Generate monthly maintenance bills and record society dues payments.', rule: financeAccessRule },
    { label: 'Events', href: '/events', description: 'Publish community events, schedules, capacities, and registrations.', rule: eventsAccessRule },
    { label: 'Staff & workforce', href: '/workforce', description: 'Manage estate personnel, shifts, attendance, and vendor rosters.', rule: membersAccessRule },
  ] as (OverviewShortcut & { rule: PortalAccessRule })[])
    .filter((item) => canOpen(item.rule))
    .map(({ rule: _rule, ...rest }) => rest);

  const communityLabel = user.communityName || `Community #${user.communityId}`;
  const roleLabel = user.role || 'Community Admin';
  const enabledModulesCount = user.enabledModules?.length ?? navGroups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <PortalAccessProvider
      portal="community-admin"
      subject={subject}
      rule={communityAdminRule}
      fallback={
        <main className="grid min-h-screen place-items-center bg-[#F8FAFF] p-6">
          <div className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-[#DCE2F2] bg-white p-8">
            <div className="h-6 w-2/3 animate-pulse rounded bg-[#DCE2F2]" />
            <div className="h-4 w-full animate-pulse rounded bg-[#E8EDF8]" />
            <div className="h-10 w-full animate-pulse rounded bg-[#E8EDF8]" />
            <p className="text-center text-xs text-[#5B6084]">Verifying community administrator permissions…</p>
          </div>
        </main>
      }
      denied={(decision) => (
        <main className="mx-auto grid min-h-screen max-w-xl place-items-center bg-[#F8FAFF] p-6">
          <div className="flex w-full flex-col items-center gap-4 rounded-xl border border-[#DCE2F2] bg-white p-8 text-center">
            <span className="material-symbols-outlined text-[40px] text-[#DC2626]" aria-hidden="true">
              lock
            </span>
            <PageHeader title="Community admin workspace unavailable" description={decision.message} />
            {decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}
            <Button variant="outline" onClick={onLogout} disabled={busy}>
              Sign out
            </Button>
          </div>
        </main>
      )}
    >
      <AdminShell
        communityLabel={communityLabel}
        roleScopeLabel={`Role scope: ${roleLabel} (${enabledModulesCount} active)`}
        navGroups={navGroups}
        activeItemId={activeItemId}
        onNavigate={(href) => navigate(href)}
        userMenu={
          <UserProfileMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel={roleLabel}
            contextLabel={communityLabel}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        <Routes>
          <Route
            path="/"
            element={
              <OverviewDashboard
                user={user}
                canMembers={canOpen(membersAccessRule)}
                canComplaints={canOpen(complaintsAccessRule)}
                canBookings={canOpen(bookingApprovalsRule)}
                canFinance={canOpen(financeAccessRule)}
                canReports={canOpen(reportsAccessRule)}
                shortcuts={shortcuts}
              />
            }
          />
          <Route path="/members" element={<MembersRouteGate user={user} />} />
          {managesRoles(user) ? <Route path="/access-control" element={<AccessControlPage />} /> : null}
          <Route path="/access-moderation" element={<CommunityAccessModerationPage />} />
          <Route path="/notices" element={<NoticesPage userId={Number(user.userId)} />} />
          <Route path="/governance" element={<GovernancePage />} />
          <Route path="/kyc" element={<KycReviewPage />} />
          <Route path="/events" element={<EventsRouteGate user={user} />} />
          <Route path="/event-admin" element={<CommunityEventAdminPage communityId={user.communityId!} />} />
          <Route path="/event-budgets" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'event-budgets' as AdminOpsExtTab} />} />
          <Route path="/tournament-budgets" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'tournament-budgets' as AdminOpsExtTab} />} />
          <Route path="/brs" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'brs' as AdminOpsExtTab} />} />
          <Route path="/inventory" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'inventory' as AdminOpsExtTab} />} />
          <Route path="/email-gallery" element={<CommunityAdminOpsExtPage communityId={user.communityId ?? 1} initialTab={'email-gallery' as AdminOpsExtTab} />} />
          <Route path="/facilities" element={<FacilitiesRouteGate user={user} />} />
          <Route path="/facility-bookings" element={<BookingApprovalsRouteGate user={user} />} />
          <Route path="/complaints" element={<ComplaintsRouteGate user={user} />} />
          <Route path="/society-dues" element={<SocietyDuesRouteGate user={user} />} />
          <Route
            path="/parking-slots"
            element={
              managesParking(user) ? (
                <ParkingSlotsPage communityId={user.communityId!} />
              ) : (
                <AccessDeniedState
                  title="Parking slots unavailable"
                  description="Your account does not have permission to manage parking. Ask an administrator for access."
                />
              )
            }
          />
          <Route path="/finance" element={<FinanceRouteGate user={user} />} />
          <Route path="/retail-pos" element={<RetailPosRouteGate user={user} />} />
          <Route path="/restaurant-ops" element={<RestaurantOpsRouteGate user={user} />} />
          <Route path="/finance-erp" element={<CommunityFinanceErpPage canManageBillingRuns={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} />} />
          <Route path="/expense-approvals" element={<ExpenseApprovalsPage viewerId={Number(user.userId)} viewerRoles={user.roles?.length ? user.roles : String(user.role ?? '').split(',').map((role) => role.trim())} />} />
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
          <Route path="/wellness-basket" element={<WellnessAdminPage canTriggerOrders={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} canReviewSwaps={hasAnyRole(user.role, user.roles, ['ADMIN', 'SUPER_ADMIN', 'DIETITIAN'])} canManageClusters={hasAnyRole(user.role, user.roles, ['ADMIN', 'SUPER_ADMIN'])} />} />
          <Route path="/wellness-basket/admin" element={<WellnessAdminPage canTriggerOrders={hasAnyRole(user.role, user.roles, ['SUPER_ADMIN'])} canReviewSwaps={hasAnyRole(user.role, user.roles, ['ADMIN', 'SUPER_ADMIN', 'DIETITIAN'])} canManageClusters={hasAnyRole(user.role, user.roles, ['ADMIN', 'SUPER_ADMIN'])} />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/analytics/:module" element={<AnalyticsPage />} />
          <Route path="/analytics/:module/:page" element={<AnalyticsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AdminShell>
      <NodModuleDrawerButton
        variant="floating"
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        activeModule={resolveNodModuleContext('community-admin', location.pathname)}
        modules={nodModules}
        reviewerName={user.fullName || user.email}
        guardrails={nodProfile.guardrails}
      />
    </PortalAccessProvider>
  );
}

function AuthHeader() {
  return (
    <header className="flex h-16 items-center justify-between border-b border-[#DCE2F2] bg-white px-4 lg:px-6">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#4F46E5] font-headline text-base font-bold text-white">
          M
        </span>
        <span className="font-headline text-base font-semibold text-[#0D0D2B]">Mana Community Admin</span>
      </div>
    </header>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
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

  if (session.status === 'loading') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFF]">
        <AuthHeader />
        <main className="flex flex-1 items-center justify-center p-6">
          <div aria-busy="true" className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-[#DCE2F2] bg-white p-8">
            <div className="h-6 w-2/3 animate-pulse rounded bg-[#DCE2F2]" />
            <div className="h-4 w-full animate-pulse rounded bg-[#E8EDF8]" />
            <div className="h-10 w-full animate-pulse rounded bg-[#E8EDF8]" />
            <p className="text-center text-xs text-[#5B6084]">Checking your Mana session…</p>
          </div>
        </main>
      </div>
    );
  }

  if (session.status === 'error') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFF]">
        <AuthHeader />
        <main className="flex flex-1 items-center justify-center p-6">
          <section className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-[#DC2626] bg-white p-8 text-center">
            <span className="material-symbols-outlined text-[40px] text-[#DC2626]" aria-hidden="true">
              wifi_off
            </span>
            <h1 className="font-headline text-lg font-semibold text-[#0D0D2B]">Session check failed</h1>
            <p className="text-sm text-[#5B6084]">{session.message}</p>
            <Button onClick={() => window.location.reload()}>Retry connection</Button>
          </section>
        </main>
      </div>
    );
  }

  if (session.status === 'signed-out') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFF]">
        <AuthHeader />
        <div className="flex-1">
          <AuthPanel
            title="Sign in to Mana Admin"
            description="Use your community staff credentials to open your assigned workspace."
            auth={auth}
            notice={sessionNotice || undefined}
            onAuthenticated={async () => {
              setSessionNotice('');
              await establishSession(await auth.getMe());
            }}
          />
        </div>
      </div>
    );
  }

  if (session.status === 'community-choice') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFF]">
        <AuthHeader />
        <main className="flex flex-1 items-center justify-center p-6">
          <Card className="w-full max-w-lg rounded-xl border-[#DCE2F2] shadow-none">
            <CardContent className="space-y-5 p-6 lg:p-8">
              <div className="space-y-1">
                <h1 className="font-headline text-lg font-semibold text-[#0D0D2B]">Choose community workspace</h1>
                <p className="text-sm text-[#5B6084]">
                  Signed in as {session.user.fullName || session.user.email || session.user.userId} · Select a residential community to manage.
                </p>
              </div>
              <form className="space-y-4" onSubmit={handleCommunitySelect}>
                <div className="flex flex-col gap-2" role="radiogroup" aria-label="Available communities">
                  {session.communities.map((community) => {
                    const idStr = String(community.communityId);
                    const isSelected = selectedCommunity === idStr;
                    return (
                      <label
                        key={community.communityId}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border p-4 transition-colors ${
                          isSelected
                            ? 'border-[#4F46E5] bg-[#EEF2FF]/60'
                            : 'border-[#DCE2F2] bg-white hover:border-[#4F46E5]/60 hover:bg-[#F8FAFF]'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="communityId"
                            value={idStr}
                            checked={isSelected}
                            onChange={() => setSelectedCommunity(idStr)}
                            className="h-4 w-4 text-[#4F46E5] focus:ring-[#4F46E5]"
                          />
                          <div>
                            <p className="text-sm font-semibold text-[#0D0D2B]">
                              {community.communityName || `Community ${community.communityId}`}
                            </p>
                            <p className="text-xs text-[#5B6084]">
                              ID #{community.communityId}{community.roles?.length ? ` · ${community.roles.join(', ')}` : ''}
                            </p>
                          </div>
                        </div>
                        <span className="material-symbols-outlined text-[18px] text-[#4F46E5]" aria-hidden="true">
                          arrow_forward
                        </span>
                      </label>
                    );
                  })}
                </div>
                {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <Button type="button" variant="outline" onClick={() => void handleLogout()} disabled={busy}>
                    Switch account
                  </Button>
                  <Button type="submit" disabled={busy || !selectedCommunity}>
                    {busy ? 'Opening…' : 'Open community'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  if (session.status === 'unassigned') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F8FAFF]">
        <AuthHeader />
        <main className="flex flex-1 items-center justify-center p-6">
          <section className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-[#DCE2F2] bg-white p-8 text-center">
            <span className="material-symbols-outlined text-[40px] text-[#B45309]" aria-hidden="true">
              domain_disabled
            </span>
            <h1 className="font-headline text-lg font-semibold text-[#0D0D2B]">No community assigned</h1>
            <p className="text-sm text-[#5B6084]">
              Signed in as {session.user.fullName || session.user.email || session.user.userId}, but no residential community or role has been linked yet. Contact your Mana Super Admin.
            </p>
            <Button variant="outline" onClick={() => void handleLogout()} disabled={busy}>
              Sign out
            </Button>
          </section>
        </main>
      </div>
    );
  }

  return <BrowserRouter><AdminWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} /></BrowserRouter>;
}
