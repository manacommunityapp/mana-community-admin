import { required } from '../../lib/formValues.ts';

export interface ParkingSlot { id: number; slotNumber: string; zone?: string | null; floor?: string | null; slotType?: string | null; status?: string | null; assignedToId?: number | null; assignedToName?: string | null; vehicleNumberPlate?: string | null; notes?: string | null }
export const SLOT_TYPES = ['COVERED', 'OPEN', 'BASEMENT', 'STILT', 'RESERVED'];

export function slotRequest(draft: { slotNumber: string; zone: string; floor: string; slotType: string; notes: string }): Record<string, string> {
  return { slotNumber: required('a slot number', draft.slotNumber), zone: draft.zone.trim(), floor: draft.floor.trim(), slotType: draft.slotType, notes: draft.notes.trim() };
}

export function filterSlots(slots: ParkingSlot[], status: string, search: string): ParkingSlot[] {
  const text = search.trim().toLowerCase();
  return slots.filter((slot) => (status === 'ALL' || slot.status === status)
    && (!text || [slot.slotNumber, slot.zone, slot.assignedToName, slot.vehicleNumberPlate].some((value) => value?.toLowerCase().includes(text))));
}
