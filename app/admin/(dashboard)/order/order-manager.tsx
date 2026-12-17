"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import {
  buttonGhost,
  buttonPrimary,
  buttonSmall,
  buttonSmallDanger,
  Field,
  FormActions,
  FormError,
  formatRupiahInput,
  inputClass,
} from "@/components/admin/form-controls";
import { ListSearch, ListSelect } from "@/components/admin/list-controls";
import { Pager } from "@/components/admin/pager";
import {
  Badge,
  Card,
  EmptyState,
  ServiceStatusBadge,
  StatStrip,
} from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import { equipmentFromFormData } from "@/lib/admin/equipment";
import {
  emptyToNull,
  textValue,
} from "@/lib/admin/form-utils";
import {
  deviceTypeLabels,
  formatDateTime,
  formatRupiah,
  fromJakartaInput,
  parseRibuan,
  serviceStatusLabels,
} from "@/lib/admin/format";
import { listHref, type ListState } from "@/lib/admin/list-params";
import {
  orderListFilters,
  type OrderFilter,
  type OrderSort,
  type OrderSortKey,
} from "@/lib/admin/order-list";
import type {
  CustomerOption,
  Device,
  Order,
  ReferralOption,
  ServiceStatus,
} from "@/lib/admin/types";

import { EquipmentField } from "./equipment-field";

const STATUSES = Object.keys(serviceStatusLabels) as ServiceStatus[];

const STATUS_OPTIONS = [
  { value: "all", label: "Semua status" },
  { value: "pengajuan_batal", label: "Pengajuan batal" },
  ...STATUSES.map((status) => ({
    value: status,
    label: serviceStatusLabels[status],
  })),
];

function SortHead({
  label,
  sortKey,
  sort,
  state,
  filters,
}: {
  label: string;
  sortKey: OrderSortKey;
  sort: OrderSort;
  state: ListState;
  filters: Record<string, string | undefined>;
}) {
  const active = sort.key === sortKey;
  const nextDir =
    sort.key === sortKey
      ? sort.dir === "desc"
        ? "asc"
        : "desc"
      : sortKey === "created" || sortKey === "cost"
        ? "desc"
        : "asc";

  return (
    <th
      aria-sort={
        active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
      }
      className="px-4 py-3 font-semibold"
    >
      <Link
        href={listHref("/admin/order", state, filters, {
          page: 1,
          sort: sortKey,
          dir: nextDir,
        })}
        className="inline-flex items-center gap-1 uppercase tracking-[0.14em] hover:text-[color:var(--bjork-text)]"
      >
        {label}
        <span aria-hidden className="text-[10px]">
          {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </Link>
    </th>
  );
}

export function OrderManager({
  orders,
  stats,
  state,
  status,
  sort,
  canDelete,
  canCreate,
}: {
  orders: Order[];
  stats: {
    total: number;
    active: number;
    pending_approval: number;
    total_amount: number;
  };
  state: ListState;
  status: OrderFilter;
  sort: OrderSort;
  canDelete: boolean;
  canCreate: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [customerId, setCustomerId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Order | null>(null);

  const [customerSearch, setCustomerSearch] = useState("");
  const [customerOptions, setCustomerOptions] = useState<CustomerOption[]>([]);
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerOption | null>(null);
  const [deviceOptions, setDeviceOptions] = useState<Device[]>([]);
  const [referralOptions, setReferralOptions] = useState<ReferralOption[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const filters = orderListFilters(status, sort);

  useEffect(() => {
    if (!showForm) return;
    let active = true;
    const term = customerSearch.trim();
    const timer = setTimeout(
      () => {
        const query = `/api/admin/customers?limit=50${term ? `&search=${encodeURIComponent(term)}` : ""}`;
        void apiRequest<{ items: CustomerOption[] }>(query).then((result) => {
          if (!active) return;
          if (result.ok) {
            setCustomerOptions(result.data.items);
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

  useEffect(() => {
    if (!showForm) return;
    let active = true;
    void apiRequest<{ items: ReferralOption[] }>("/api/admin/referrals").then(
      (result) => {
        if (!active) return;
        if (result.ok) setReferralOptions(result.data.items);
        else setOptionsError(result.message);
      },
    );
    return () => {
      active = false;
    };
  }, [showForm]);

  useEffect(() => {
    if (!showForm || !customerId) return;
    let active = true;
    void apiRequest<{ items: Device[] }>(
      `/api/admin/devices?customer_id=${customerId}&limit=100`,
    ).then((result) => {
      if (!active) return;
      if (result.ok) {
        setDeviceOptions(result.data.items);
        setOptionsError(null);
      } else {
        setOptionsError(result.message);
      }
    });
    return () => {
      active = false;
    };
  }, [showForm, customerId]);

  const customerDevices = useMemo(
    () => deviceOptions.filter((device) => device.customer_id === customerId),
    [deviceOptions, customerId],
  );

  const customerChoices =
    selectedCustomer &&
    !customerOptions.some((customer) => customer.id === selectedCustomer.id)
      ? [selectedCustomer, ...customerOptions]
      : customerOptions;

  function openCreate() {
    setError(null);
    setOptionsError(null);
    setCustomerId("");
    setDeviceId("");
    setCustomerSearch("");
    setSelectedCustomer(null);
    setDeviceOptions([]);
    setFormKey((value) => value + 1);
    setShowForm(true);
    requestAnimationFrame(() => {
      document.getElementById("order-form")?.scrollIntoView({ block: "start" });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const payload = {
      customer_id: textValue(form.get("customer_id")),
      device_id: textValue(form.get("device_id")),
      complaint: textValue(form.get("complaint")),
      diagnosis: emptyToNull(form.get("diagnosis")),
      estimated_finish_at: fromJakartaInput(
        textValue(form.get("estimated_finish_at")),
      ),
      total_amount: parseRibuan(textValue(form.get("total_amount"))),
      action_plan: emptyToNull(form.get("action_plan")),
      device_password: emptyToNull(form.get("device_password")),
      customer_note: emptyToNull(form.get("customer_note")),
      pickup_scheduled_at: fromJakartaInput(
        textValue(form.get("pickup_scheduled_at")),
      ),
      referral_code_id: textValue(form.get("referral_code_id")) || null,
      equipment: equipmentFromFormData(
        (name) => form.get(name),
        (name) => form.getAll(name),
      ),
    };

    const result = await apiRequest<Order>("/api/admin/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success(`Order ${result.data.ticket_number} dibuat.`);
    setShowForm(false);
    router.refresh();
  }

  async function handleDelete(order: Order) {
    setBusyId(order.id);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/orders/${order.id}`,
      { method: "DELETE" },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }

    setPendingDelete(null);
    toast.success(`Order ${order.ticket_number} dihapus.`);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total order", value: stats.total },
          { label: "Aktif", value: stats.active, tone: "accent" },
          {
            label: "Perlu persetujuan",
            value: stats.pending_approval,
            tone: "warning",
          },
          {
            label: "Estimasi biaya",
            value: formatRupiah(stats.total_amount),
            hint: "Dari semua order",
          },
        ]}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <ListSearch
            path="/admin/order"
            state={state}
            filters={filters}
            placeholder="Cari tiket, pelanggan, perangkat, keluhan…"
          />
          <ListSelect
            path="/admin/order"
            state={state}
            filters={filters}
            name="status"
            label="Status order"
            value={status}
            options={STATUS_OPTIONS}
          />
        </div>
        {canCreate ? (
          <button type="button" onClick={openCreate} className={buttonPrimary}>
            Order baru
          </button>
        ) : null}
      </div>

      {showForm && canCreate ? (
        <div id="order-form">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[color:var(--bjork-text)]">
                  Order servis baru
                </h2>
                <p className="text-xs text-[color:var(--bjork-text-muted)]">
                  Nomor tiket dibuat otomatis oleh database.
                </p>
              </div>
              <button
                type="button"
                className={buttonGhost}
                onClick={() => setShowForm(false)}
              >
                Tutup
              </button>
            </div>

            <form key={formKey} onSubmit={handleSubmit} className="space-y-4">
              {optionsError ? (
                <p className="text-xs text-[color:var(--blk-error)]">
                  {optionsError}
                </p>
              ) : null}
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Cari pelanggan" hint="Ketik nama atau nomor HP.">
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(event) => setCustomerSearch(event.target.value)}
                    placeholder="Nama atau nomor HP…"
                    aria-label="Cari pelanggan"
                    className={inputClass}
                  />
                </Field>
                <Field label="Pelanggan">
                  <select
                    name="customer_id"
                    className={inputClass}
                    required
                    value={customerId}
                    onChange={(event) => {
                      const id = event.target.value;
                      setCustomerId(id);
                      setDeviceId("");
                      setSelectedCustomer(
                        customerChoices.find((customer) => customer.id === id) ??
                          null,
                      );
                    }}
                  >
                    <option value="" disabled>
                      {customerChoices.length === 0
                        ? "Tidak ada pelanggan cocok"
                        : "Pilih pelanggan"}
                    </option>
                    {customerChoices.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.full_name} · {customer.phone}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label="Perangkat"
                  hint={
                    customerId
                      ? undefined
                      : "Pilih pelanggan dulu untuk melihat perangkatnya."
                  }
                >
                  <select
                    name="device_id"
                    className={inputClass}
                    required
                    disabled={!customerId}
                    value={deviceId}
                    onChange={(event) => setDeviceId(event.target.value)}
                  >
                    <option value="" disabled>
                      {customerDevices.length === 0
                        ? "Pelanggan ini belum punya perangkat"
                        : "Pilih perangkat"}
                    </option>
                    {customerDevices.map((device) => (
                      <option key={device.id} value={device.id}>
                        {deviceTypeLabels[device.device_type]} · {device.brand}{" "}
                        {device.model}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Estimasi selesai (opsional)">
                  <input
                    name="estimated_finish_at"
                    type="datetime-local"
                    className={inputClass}
                  />
                </Field>

                <Field label="Estimasi biaya (Rp)">
                  <input
                    name="total_amount"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    className={inputClass}
                    defaultValue=""
                    placeholder="Contoh: 250.000"
                    onChange={formatRupiahInput}
                  />
                </Field>
              </div>

              <Field label="Keluhan">
                <textarea
                  name="complaint"
                  rows={3}
                  className={inputClass}
                  required
                  minLength={3}
                  maxLength={2000}
                  placeholder="Contoh: layar berkedip dan baterai cepat habis."
                />
              </Field>

              <EquipmentField initial={[]} />

              <Field label="Diagnosa awal (opsional)">
                <textarea
                  name="diagnosis"
                  rows={2}
                  maxLength={2000}
                  className={inputClass}
                />
              </Field>

              <Field label="Tindakan (opsional)" hint="Rencana perbaikan yang akan dikerjakan.">
                <textarea
                  name="action_plan"
                  rows={2}
                  maxLength={2000}
                  className={inputClass}
                />
              </Field>

              <div className="grid gap-4 md:grid-cols-2">
                <Field
                  label="Password perangkat (opsional)"
                  hint="Disimpan untuk staf. Di post channel hanya tampil sebagai penanda."
                >
                  <input
                    name="device_password"
                    maxLength={200}
                    autoComplete="off"
                    className={inputClass}
                  />
                </Field>
                <Field label="Jadwal pengambilan (opsional)">
                  <input
                    name="pickup_scheduled_at"
                    type="datetime-local"
                    className={inputClass}
                  />
                </Field>
              </div>

              <Field label="Catatan pelanggan (opsional)">
                <textarea
                  name="customer_note"
                  rows={2}
                  maxLength={2000}
                  className={inputClass}
                />
              </Field>

              {referralOptions.length > 0 ? (
                <Field label="Kode referral (opsional)">
                  <select
                    name="referral_code_id"
                    className={inputClass}
                    defaultValue=""
                  >
                    <option value="">Tanpa referral</option>
                    {referralOptions.map((referral) => (
                      <option key={referral.id} value={referral.id}>
                        {referral.code}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : null}

              <FormError message={error} />

              <FormActions>
                <button
                  type="submit"
                  disabled={busy || !customerId || !deviceId}
                  className={buttonPrimary}
                >
                  {busy ? "Menyimpan…" : "Buat order"}
                </button>
                {customerId && customerDevices.length === 0 ? (
                  <Link href="/admin/perangkat" className={buttonGhost}>
                    Tambah perangkat dulu
                  </Link>
                ) : null}
              </FormActions>
            </form>
          </Card>
        </div>
      ) : null}

      {orders.length === 0 ? (
        <EmptyState
          title="Belum ada order"
          description="Buat order baru setelah pelanggan dan perangkatnya terdaftar."
        />
      ) : (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                <tr>
                  <SortHead
                    label="Tiket"
                    sortKey="ticket"
                    sort={sort}
                    state={state}
                    filters={filters}
                  />
                  <SortHead
                    label="Pelanggan"
                    sortKey="customer"
                    sort={sort}
                    state={state}
                    filters={filters}
                  />
                  <th className="px-4 py-3 font-semibold">Perangkat</th>
                  <SortHead
                    label="Status"
                    sortKey="status"
                    sort={sort}
                    state={state}
                    filters={filters}
                  />
                  <th className="px-4 py-3 font-semibold">Teknisi</th>
                  <SortHead
                    label="Biaya"
                    sortKey="cost"
                    sort={sort}
                    state={state}
                    filters={filters}
                  />
                  <th className="px-4 py-3 font-semibold">Estimasi</th>
                  <SortHead
                    label="Masuk"
                    sortKey="created"
                    sort={sort}
                    state={state}
                    filters={filters}
                  />
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-t border-[color:var(--bjork-border)]">
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link
                        href={`/admin/order/${order.id}`}
                        className="font-mono text-xs text-[color:var(--blk-accent-ink)] hover:text-[color:var(--bjork-text)]"
                      >
                        {order.ticket_number}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[color:var(--bjork-text)]">
                        {order.customer?.full_name ?? "—"}
                      </p>
                      <p className="text-xs text-[color:var(--bjork-text-muted)]">
                        {order.customer?.phone ?? ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[color:var(--bjork-text-muted)]">
                      {order.device ? (
                        <>
                          <span className="block text-[color:var(--bjork-text)]">
                            {order.device.brand} {order.device.model}
                          </span>
                          <span className="text-xs">
                            {deviceTypeLabels[order.device.device_type]}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ServiceStatusBadge status={order.status} />
                        {order.cancel_requested_at &&
                        order.status !== "batal" ? (
                          <Badge tone="amber" dot>
                            Pengajuan batal
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[color:var(--bjork-text-muted)]">
                      {order.technician?.full_name ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[color:var(--bjork-text-muted)]">
                      {formatRupiah(order.total_amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                      {formatDateTime(order.estimated_finish_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                      {formatDateTime(order.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Link
                          href={`/admin/order/${order.id}`}
                          className={buttonSmall}
                        >
                          Detail
                        </Link>
                        {canDelete ? (
                          <button
                            type="button"
                            className={buttonSmallDanger}
                            disabled={busyId === order.id}
                            onClick={() => setPendingDelete(order)}
                          >
                            {busyId === order.id ? "…" : "Hapus"}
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
        path="/admin/order"
        state={state}
        total={stats.total}
        filters={filters}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Hapus order ${pendingDelete?.ticket_number ?? ""}?`}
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
