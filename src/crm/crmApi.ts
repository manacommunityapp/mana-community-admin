import { createCposCrmApi, type CposCrmApi } from '@manacommunityapp/api-sdk';
import type { CrmStage } from '@manacommunityapp/types';
import { api } from '../lib/api';

export const crmApi: CposCrmApi = createCposCrmApi(api);

export const CRM_ACTIVE_STAGES: CrmStage[] = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'SITE_VISIT',
  'NEGOTIATION',
  'CLOSED',
];

export const CRM_ALL_STAGES: CrmStage[] = [...CRM_ACTIVE_STAGES, 'LOST'];

export const CRM_SOURCES = [
  'PORTAL',
  'REFERRAL',
  'WALK_IN',
  'BROKER',
  'WHATSAPP',
  'WEBSITE',
  'SOCIAL_MEDIA',
] as const;

export const CRM_STAGE_META: Record<
  CrmStage,
  { label: string; badge: 'info' | 'warning' | 'success' | 'danger' | 'default'; probability: number }
> = {
  NEW: { label: 'New', badge: 'info', probability: 5 },
  CONTACTED: { label: 'Contacted', badge: 'info', probability: 15 },
  QUALIFIED: { label: 'Qualified', badge: 'warning', probability: 35 },
  SITE_VISIT: { label: 'Site Visit', badge: 'warning', probability: 55 },
  NEGOTIATION: { label: 'Negotiation', badge: 'warning', probability: 75 },
  CLOSED: { label: 'Closed Won', badge: 'success', probability: 100 },
  LOST: { label: 'Lost', badge: 'danger', probability: 0 },
};

export function formatLakhs(lakhs?: number | null): string {
  const n = Number(lakhs ?? 0);
  if (!Number.isFinite(n) || n <= 0) return '—';
  return `₹${n.toLocaleString('en-IN')} L`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
