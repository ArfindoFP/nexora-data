"use client";

import { Field, inputClass } from "@/components/admin/form-controls";
import {
  EQUIPMENT_PRESETS,
  type EquipmentItem,
} from "@/lib/admin/equipment";

type Preset = (typeof EQUIPMENT_PRESETS)[number];

/** Checkbox bawaan pelanggan. */
export function EquipmentField({ initial }: { initial: EquipmentItem[] }) {
  const find = (label: string) =>
    initial.find((item) => item.label.toLowerCase() === label.toLowerCase());
  const custom = initial.find(
    (item) => !EQUIPMENT_PRESETS.includes(item.label as Preset),
  );

  return (
    <Field
      label="Kelengkapan unit"
      hint="Bawaan pelanggan yang dititipkan. Teknisi hanya bisa melihat."
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {EQUIPMENT_PRESETS.map((label) => {
          const item = find(label);
          return (
            <label
              key={label}
              className="flex items-center gap-2 text-sm text-[color:var(--bjork-text)]"
            >
              <input
                type="checkbox"
                name="equipment"
                value={label}
                defaultChecked={Boolean(item)}
                className="size-4 accent-[var(--bjork-accent)]"
              />
              <span>{label}</span>
            </label>
          );
        })}
      </div>

      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          name="equipment_other"
          defaultValue={custom?.label ?? ""}
          maxLength={40}
          placeholder="Bawaan lain (opsional)"
          className={inputClass}
        />
      </div>
    </Field>
  );
}
