import { useState, type FormEvent, type ReactNode } from 'react';
import { Button, Input, Select } from '@manacommunityapp/ui-kit';

/** Reports whether the item was saved. A refused form keeps what was typed. */
type Add = (item: Record<string, unknown>) => Promise<boolean>;

const optionalNumber = (value: string) => (value.trim() ? Number(value) : undefined);

function AddForm({ title, disabled, onSubmit, children }: { title: string; disabled: boolean; onSubmit(): Promise<void>; children: ReactNode }) {
  function submit(event: FormEvent) {
    event.preventDefault();
    void onSubmit();
  }
  return (
    <form className="space-y-2 border-t border-slate-200 pt-3" onSubmit={submit}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{children}</div>
      <Button type="submit" size="sm" variant="outline" disabled={disabled}>{title}</Button>
    </form>
  );
}

const EMPTY_GENERATOR = { name: '', makeModel: '', serialNumber: '', capacityKva: '', fuelTankCapacityLiters: '', currentFuelLiters: '' };

export function AddGeneratorForm({ disabled, onAdd }: { disabled: boolean; onAdd: Add }) {
  const [form, setForm] = useState(EMPTY_GENERATOR);
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  return (
    <AddForm title="Add generator" disabled={disabled} onSubmit={async () => {
      const saved = await onAdd({
        name: form.name.trim(),
        makeModel: form.makeModel.trim(),
        serialNumber: form.serialNumber.trim(),
        capacityKva: Number(form.capacityKva),
        fuelTankCapacityLiters: Number(form.fuelTankCapacityLiters),
        currentFuelLiters: optionalNumber(form.currentFuelLiters),
      });
      if (saved) setForm(EMPTY_GENERATOR);
    }}>
      <Input required aria-label="Generator name" placeholder="Name (e.g. DG 1)" maxLength={100} {...field('name')} />
      <Input required aria-label="Make and model" placeholder="Make and model" maxLength={120} {...field('makeModel')} />
      <Input required aria-label="Serial number" placeholder="Serial number" maxLength={80} {...field('serialNumber')} />
      <Input required aria-label="Capacity in kVA" type="number" min="1" placeholder="Capacity (kVA)" {...field('capacityKva')} />
      <Input required aria-label="Fuel tank size in litres" type="number" min="1" placeholder="Fuel tank size (litres)" {...field('fuelTankCapacityLiters')} />
      <Input aria-label="Fuel now in litres" type="number" min="0" placeholder="Fuel now (litres)" {...field('currentFuelLiters')} />
    </AddForm>
  );
}

const EMPTY_TANK = { name: '', tankType: 'UG_RAW', capacityLiters: '', currentLevelLiters: '' };

export function AddWaterTankForm({ disabled, onAdd }: { disabled: boolean; onAdd: Add }) {
  const [form, setForm] = useState(EMPTY_TANK);
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) });
  return (
    <AddForm title="Add water tank" disabled={disabled} onSubmit={async () => {
      const saved = await onAdd({
        name: form.name.trim(),
        tankType: form.tankType,
        capacityLiters: Number(form.capacityLiters),
        currentLevelLiters: optionalNumber(form.currentLevelLiters),
      });
      if (saved) setForm(EMPTY_TANK);
    }}>
      <Input required aria-label="Tank name" placeholder="Name (e.g. Tower A overhead tank)" maxLength={120} {...field('name')} />
      <Select aria-label="Tank type" {...field('tankType')}>
        <option value="UG_RAW">Underground, raw water</option>
        <option value="UG_TREATED">Underground, treated water</option>
        <option value="UG_SOFT">Underground, soft water</option>
        <option value="UG_FIRE_RESERVE">Underground, fire reserve</option>
        <option value="OHT_TOWER_A">Overhead, tower A</option>
        <option value="OHT_TOWER_B">Overhead, tower B</option>
        <option value="OHT_TOWER_C">Overhead, tower C</option>
      </Select>
      <Input required aria-label="Capacity in litres" type="number" min="1" placeholder="Capacity (litres)" {...field('capacityLiters')} />
      <Input aria-label="Water now in litres" type="number" min="0" placeholder="Water now (litres)" {...field('currentLevelLiters')} />
    </AddForm>
  );
}
