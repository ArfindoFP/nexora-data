"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonGhost,
  buttonPrimary,
  buttonSmall,
  buttonSmallDanger,
  Field,
  FormActions,
  FormError,
  inputClass,
} from "@/components/admin/form-controls";
import { ListSearch, ListSelect } from "@/components/admin/list-controls";
import { Pager } from "@/components/admin/pager";
import {
  Card,
  EmptyState,
  StatStrip,
} from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import { emptyToNull, textValue } from "@/lib/admin/form-utils";
import { deviceTypeLabels, formatDate } from "@/lib/admin/format";
import type { ListState } from "@/lib/admin/list-params";
import type {
  CustomerOption,
  Device,
  DeviceType,
} from "@/lib/admin/types";

const DEVICE_TYPES: DeviceType[] = ["hp", "laptop", "pc", "printer"];

const TYPE_OPTIONS = [
  { value: "all", label: "Semua jenis" },
  ...DEVICE_TYPES.map((type) => ({
    value: type,
    label: deviceTypeLabels[type],
  })),
];

export function DeviceManager({
  devices,
  stats,
  state,
  typeFilter,
  canManage,
  canDelete,
}: {
  devices: Device[];
  stats: {
    total: number;
    with_serial: number;
    without_serial: number;
    unique_customers: number;
  };
  state: ListState;
  typeFilter: "all" | DeviceType;
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Device | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Device | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const filters = { tipe: typeFilter === "all" ? undefined : typeFilter };

  useEffect(() => {
    if (!showForm) return;
    let active = true;
    const term = customerSearch.trim();
    const timer = setTimeout(
      () => {
        const query = `/api/admin/customers?limit=100${term ? `&search=${encodeURIComponent(term)}` : ""}`;
        void apiRequest<{ items: CustomerOption[] }>(query).then((result) => {
          if (!active) return;
          if (result.ok) {
            setCustomers(result.data.items);
            setOptionsError(null);
          } else {
            setOptionsError(result.message);
          }
        });
      },
      term ? 250 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [showForm, customerSearch]);

  const customerChoices =
    editing && !customers.some((customer) => customer.id === editing.customer_id)
      ? [
          {
            id: editing.customer_id,
            full_name: editing.customer?.full_name ?? "Pelanggan terpilih",
            phone: editing.customer?.phone ?? "",
          },
          ...customers,
        ]
      : customers;

  function openCreate() {
    setEditing(null);
    setError(null);
    setOptionsError(null);
    setCustomerSearch("");
    setCustomers([]);
    setShowForm(true);
    setFormKey((value) => value + 1);
    requestAnimationFrame(() => {
      document.getElementById("device-form")?.scrollIntoView({ block: "start" });
    });
  }

  function openEdit(device: Device) {
    setEditing(device);
    setError(null);
    setOptionsError(null);
    setCustomerSearch("");
    setCustomers([]);
    setShowForm(true);
    setFormKey((value) => value + 1);
    requestAnimationFrame(() => {
      document.getElementById("device-form")?.scrollIntoView({ block: "start" });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const payload = {
      customer_id: textValue(form.get("customer_id")),
      device_type: textValue(form.get("device_type")),
      brand: textValue(form.get("brand")),
      model: textValue(form.get("model")),
      serial_number: emptyToNull(form.get("serial_number")),
      notes: emptyToNull(form.get("notes")),
    };

    const result = await apiRequest<Device>(
      editing ? `/api/admin/devices/${editing.id}` : "/api/admin/devices",
      {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      },
    );

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success(
      editing ? "Perubahan perangkat disimpan." : "Perangkat baru ditambahkan.",
    );
    setEditing(null);
    setShowForm(false);
    router.refresh();
  }

  async function handleDelete(device: Device) {
    const label = `${device.brand} ${device.model}`.trim();

    setBusyId(device.id);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/devices/${device.id}`,
      { method: "DELETE" },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }

    setPendingDelete(null);
    toast.success(`Perangkat "${label}" dihapus.`);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total perangkat", value: stats.total },
          {
            label: "Punya serial",
            value: stats.with_serial,
            tone: "accent",
          },
          { label: "Pelanggan unik", value: stats.unique_customers },
          {
            label: "Tanpa serial",
            value: stats.without_serial,
            tone: "warning",
          },
        ]}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <ListSearch
            path="/admin/perangkat"
            state={state}
            filters={filters}
            placeholder="Cari merek, model, serial, atau pelanggan…"
          />
          <ListSelect
            path="/admin/perangkat"
            state={state}
            filters={filters}
            name="tipe"
            label="Jenis perangkat"
            value={typeFilter}
            options={TYPE_OPTIONS}
          />
        </div>
        {canManage ? (
          <button type="button" onClick={openCreate} className={buttonPrimary}>
            Tambah perangkat
          </button>
        ) : null}
      </div>

      {showForm && canManage ? (
        <div id="device-form">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[color:var(--bjork-text)]">
                {editing ? "Ubah perangkat" : "Perangkat baru"}
              </h2>
              <button
                type="button"
                className={buttonGhost}
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
              >
                Tutup
              </button>
            </div>

            <form
              key={`${editing?.id ?? "new"}-${formKey}`}
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {optionsError ? (
                <p className="text-xs text-[color:var(--blk-error)]">
                  {optionsError}
                </p>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Cari pelanggan" hint="Ketik nama pelanggan.">
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(event) => setCustomerSearch(event.target.value)}
                    placeholder="Nama pelanggan…"
                    aria-label="Cari pelanggan"
                    className={inputClass}
                  />
                </Field>
                <Field label="Pelanggan">
                  <select
                    name="customer_id"
                    className={inputClass}
                    required
                    defaultValue={editing?.customer_id ?? ""}
                  >
                    <option value="" disabled>
                      Pilih pelanggan
                    </option>
                    {customerChoices.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.full_name} · {customer.phone}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Jenis perangkat">
                  <select
                    name="device_type"
                    className={inputClass}
                    required
                    defaultValue={editing?.device_type ?? "hp"}
                  >
                    {DEVICE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {deviceTypeLabels[type]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Merek">
                  <input
                    name="brand"
                    className={inputClass}
                    required
                    maxLength={80}
                    defaultValue={editing?.brand ?? ""}
                  />
                </Field>
                <Field label="Model">
                  <input
                    name="model"
                    className={inputClass}
                    maxLength={120}
                    defaultValue={editing?.model ?? ""}
                  />
                </Field>
                <Field label="Nomor serial (opsional)">
                  <input
                    name="serial_number"
                    className={inputClass}
                    maxLength={120}
                    defaultValue={editing?.serial_number ?? ""}
                  />
                </Field>
              </div>

              <Field label="Catatan (opsional)">
                <textarea
                  name="notes"
                  rows={2}
                  className={inputClass}
                  defaultValue={editing?.notes ?? ""}
                />
              </Field>

              <FormError message={error} />

              <FormActions>
                <button type="submit" disabled={busy} className={buttonPrimary}>
                  {busy ? "Menyimpan…" : editing ? "Simpan perubahan" : "Tambah"}
                </button>
              </FormActions>
            </form>
          </Card>
        </div>
      ) : null}

      {devices.length === 0 ? (
        <EmptyState
          title="Belum ada perangkat"
          description="Tambahkan perangkat milik pelanggan agar bisa dibuatkan order servis."
        />
      ) : (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Perangkat</th>
                  <th className="px-4 py-3 font-semibold">Jenis</th>
                  <th className="px-4 py-3 font-semibold">Pelanggan</th>
                  <th className="px-4 py-3 font-semibold">Serial</th>
                  <th className="px-4 py-3 font-semibold">Dibuat</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((device) => (
                  <tr key={device.id} className="border-t border-[color:var(--bjork-border)]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[color:var(--bjork-text)]">
                        {device.brand} {device.model}
                      </p>
                      {device.notes ? (
                        <p className="max-w-[18rem] truncate text-xs text-[color:var(--bjork-text-muted)]">
                          {device.notes}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs text-[color:var(--bjork-text-muted)]">
                        {deviceTypeLabels[device.device_type]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[color:var(--bjork-text-muted)]">
                      {device.customer?.full_name ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[color:var(--bjork-text-muted)]">
                      {device.serial_number ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                      {formatDate(device.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {canManage ? (
                          <button
                            type="button"
                            className={buttonSmall}
                            onClick={() => openEdit(device)}
                          >
                            Ubah
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type="button"
                            className={buttonSmallDanger}
                            disabled={busyId === device.id}
                            onClick={() => setPendingDelete(device)}
                          >
                            {busyId === device.id ? "…" : "Hapus"}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Pager
        path="/admin/perangkat"
        state={state}
        total={stats.total}
        filters={filters}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Hapus perangkat "${pendingDelete ? `${pendingDelete.brand} ${pendingDelete.model}`.trim() : ""}"?`}
        confirmLabel="Hapus permanen"
        confirmMode="hold"
        tone="danger"
        busy={pendingDelete ? busyId === pendingDelete.id : false}
        onClose={() => {
          if (busyId === null) setPendingDelete(null);
        }}
        onConfirm={() => pendingDelete && handleDelete(pendingDelete)}
      />
    </div>
  );
}
