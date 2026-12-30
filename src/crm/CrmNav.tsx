import { useLocation } from 'react-router';
import { ModuleTabs } from '../components/StitchUi';

const CRM_TABS = [
  { label: 'Pipeline', path: '/cpos/crm', exact: true },
  { label: 'Leads', path: '/cpos/crm/leads', exact: false },
  { label: 'Real Estate OS', path: '/cpos/crm/real-estate', exact: false },
  { label: 'Analytics', path: '/cpos/crm/analytics', exact: false },
  { label: 'Leaderboard & Targets', path: '/cpos/crm/leaderboard', exact: false },
  { label: 'Brokers', path: '/cpos/crm/brokers', exact: false },
  { label: 'Approvals', path: '/cpos/crm/approvals', exact: false },
  { label: 'Drip & Campaigns', path: '/cpos/crm/drip', exact: false },
  { label: 'Workflows', path: '/cpos/crm/workflows', exact: false },
  { label: 'Reports', path: '/cpos/crm/reports', exact: false },
  { label: 'Integrations', path: '/cpos/crm/integrations', exact: false },
] as const;

export function CrmNav() {
  const { pathname } = useLocation();

  return (
    <ModuleTabs
      label="CPOS CRM sections"
      className="mb-2"
      items={CRM_TABS.map((tab) => ({
        label: tab.label,
        to: tab.path,
        active: tab.exact ? pathname === tab.path : pathname.startsWith(tab.path),
      }))}
    />
  );
}
