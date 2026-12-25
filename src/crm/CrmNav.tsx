import { Link, useLocation } from 'react-router';
import { cn } from '@manacommunityapp/ui-kit';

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
    <nav aria-label="CPOS CRM sections" className="mb-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {CRM_TABS.map((tab) => {
        const active = tab.exact ? pathname === tab.path : pathname.startsWith(tab.path);
        return (
          <Link
            key={tab.path}
            to={tab.path}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              active
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
