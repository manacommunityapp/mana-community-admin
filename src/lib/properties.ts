import type { ApiClient } from '@manacommunityapp/api-sdk';

export interface PropertyUnit { id: string; unitNumber: string; tower: string; configuration?: string; status: string }
export interface UnitPage { units: PropertyUnit[]; total: number }
export interface OccupancyTotals { total: number; occupied: number; vacant: number }
export interface Lease { id: number; tenantName: string; unitNumber?: string; endDate?: string | null; daysToExpiry?: number | null }
export interface NewUnit {
  projectName: string; tower: string; floorNumber: number; unitNumber: string;
  configuration: string; carpetAreaSqft: number; basePriceLakhs: number;
}

/** The server returns at most 100 units a page. */
export const UNIT_PAGE_SIZE = 100;

interface TowerSummary { totalUnits?: number; occupiedUnits?: number; towers?: { vacantCount?: number }[] }

/** Units on hold or being renovated are neither occupied nor vacant, so vacant is counted rather than worked out. */
export function occupancyTotals(summary: TowerSummary): OccupancyTotals {
  return {
    total: summary.totalUnits ?? 0,
    occupied: summary.occupiedUnits ?? 0,
    vacant: (summary.towers ?? []).reduce((sum, tower) => sum + (tower.vacantCount ?? 0), 0),
  };
}

export function createPropertiesApi(client: ApiClient) {
  return {
    listUnits: async (): Promise<UnitPage> => {
      const page = await client.get<{ content?: PropertyUnit[]; totalElements?: number }>(`/cpos/units?size=${UNIT_PAGE_SIZE}`);
      return { units: page.content ?? [], total: page.totalElements ?? 0 };
    },
    occupancy: async () => occupancyTotals(await client.get<TowerSummary>('/cpos/towers/summary')),
    listLeases: () => client.get<Lease[]>('/cpos/leases'),
    createUnit: (unit: NewUnit) => client.post<unknown>('/v1/cpos/crm/units', unit),
  };
}
