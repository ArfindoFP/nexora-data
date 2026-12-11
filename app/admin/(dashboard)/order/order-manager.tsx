"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";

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
import type {
  CustomerOption,
  Device,
  Order,
  ReferralOption,
  ServiceStatus,
} from "@/lib/admin/types";

import { EquipmentField } from "./equipment-field";

const STATUSES = Object.keys(serviceStatusLabels) as ServiceStatus[];

type OrderSortKey = "ticket" | "customer" | "status" | "cost" | "created";
type OrderSort = { key: OrderSortKey; dir: "asc" | "desc" };

const PAGE_SIZE = 25;

function SortHead({
  label,
  sortKey,
  sort,
  onSort,
}: {
  label: string;
  sortKey: OrderSortKey;
  sort: OrderSort;
  onSort: (key: OrderSortKey) => void;
}) {
  const active = sort.key === sortKey;

  return (
    <th
      aria-sort={
        active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
      }
      className="px-4 py-3 font-semibold"
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className="inline-flex items-center gap-1 uppercase tracking-[0.14em] hover:text-[color:var(--bjork-text)]"
      >
        {label}
        <span aria-hidden className="text-[10px]">
          {active ? (sort.dir === "asc" ? "↑" : "↓") : "↕"}
        </span>
      </button>
    </th>
  );
}

export type OrderFilter = "all" | ServiceStatus | "pengajuan_batal";

export function OrderManager({
  orders,
  total,
  customers,
  devices,
  referrals,
  canDelete,
  canCreate,
  initialFilter = "all",
}: {
  orders: Order[];
  total: number;
  customers: CustomerOption[];
  devices: Device[];
  referrals: ReferralOption[];
  canDelete: boolean;
  canCreate: boolean;
  initialFilter?: OrderFilter;
}) {
  const router = useRouter();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderFilter>(initialFilter);
  const [sort, setSort] = useState<OrderSort>({
    key: "created",
    dir: "desc",
  });
  const [page, setPage] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [customerId, setCustomerId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Order | null>(null);

  const customerDevices = useMemo(
    () => devices.filter((device) => device.customer_id === customerId),
    [devices, customerId],
  );

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter === "pengajuan_batal") {
        if (!order.cancel_requested_at || order.status === "batal") return false;
      } else if (statusFilter !== "all" && order.status !== statusFilter) {
        return false;
      }
      if (!term) return true;
      return (
        order.ticket_number.toLowerCase().includes(term) ||
        (order.customer?.full_name ?? "").toLowerCase().includes(term) ||
        (order.customer?.phone ?? "").includes(term) ||
        (order.device?.brand ?? "").toLowerCase().includes(term) ||
        (order.device?.model ?? "").toLowerCase().includes(term) ||
        order.complaint.toLowerCase().includes(term)
      );
    });
  }, [orders, search, statusFilter]);

  const sorted = useMemo(() => {
    const direction = sort.dir === "asc" ? 1 : -1;
    const value = (order: Order) => {
      switch (sort.key) {
        case "ticket":
          return order.ticket_number;
        case "customer":
          return (order.customer?.full_name ?? "").toLowerCase();
        case "status":
          return order.status;
        case "cost":
          return order.total_amount;
        default:
          return order.created_at;
      }
    };

    return [...filtered].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (left === right) return 0;
      const compared =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right));
      return compared * direction;
    });
  }, [filtered, sort]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const paged = sorted.slice(
    currentPage * PAGE_SIZE,
    currentPage * PAGE_SIZE + PAGE_SIZE,
  );

  function toggleSort(key: OrderSortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "created" || key === "cost" ? "desc" : "asc" },
    );
    setPage(0);
  }

  function openCreate() {
    setError(null);
    setCustomerId("");
    setDeviceId("");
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
          { label: "Total order", value: total },
          {
            label: "Aktif",
            value: orders.filter(
              (order) =>
                !["selesai", "diambil", "batal"].includes(order.status),
            ).length,
            tone: "accent",
          },
          {
            label: "Perlu persetujuan",
            value: orders.filter(
              (order) => order.status === "menunggu_persetujuan",
            ).length,
            tone: "warning",
          },
          {
            label: "Estimasi biaya",
            value: formatRupiah(
              orders.reduce((total, order) => total + order.total_amount, 0),
            ),
            hint: "Dari order terbaru",
          },
        ]}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            className={`${inputClass} sm:max-w-xs`}
            placeholder="Cari tiket, pelanggan, perangkat, keluhan…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(0);
            }}
          />
          <select
            className={`${inputClass} sm:max-w-[11rem]`}
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as OrderFilter);
              setPage(0);
            }}
          >
            <option value="all">Semua status</option>
            <option value="pengajuan_batal">Pengajuan batal</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {serviceStatusLabels[status]}
              </option>
            ))}
          </select>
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
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Pelanggan">
                  <select
                    name="customer_id"
                    className={inputClass}
                    required
                    value={customerId}
                    onChange={(event) => {
                      setCustomerId(event.target.value);
                      setDeviceId("");
                    }}
                  >
                    <option value="" disabled>
                      Pilih pelanggan
                    </option>
                    {customers.map((customer) => (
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

              {referrals.length > 0 ? (
                <Field label="Kode referral (opsional)">
                  <select
                    name="referral_code_id"
                    className={inputClass}
                    defaultValue=""
                  >
                    <option value="">Tanpa referral</option>
                    {referrals.map((referral) => (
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

      {filtered.length === 0 ? (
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
                    onSort={toggleSort}
                  />
                  <SortHead
                    label="Pelanggan"
                    sortKey="customer"
                    sort={sort}
                    onSort={toggleSort}
                  />
                  <th className="px-4 py-3 font-semibold">Perangkat</th>
                  <SortHead
                    label="Status"
                    sortKey="status"
                    sort={sort}
                    onSort={toggleSort}
                  />
                  <th className="px-4 py-3 font-semibold">Teknisi</th>
                  <SortHead
                    label="Biaya"
                    sortKey="cost"
                    sort={sort}
                    onSort={toggleSort}
                  />
                  <th className="px-4 py-3 font-semibold">Estimasi</th>
                  <SortHead
                    label="Masuk"
                    sortKey="created"
                    sort={sort}
                    onSort={toggleSort}
                  />
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((order) => (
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
          <div className="flex flex-col gap-2 border-t border-[color:var(--bjork-border)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-[color:var(--bjork-text-muted)]">
              {currentPage * PAGE_SIZE + 1}–
              {Math.min(sorted.length, (currentPage + 1) * PAGE_SIZE)} dari{" "}
              {sorted.length} order
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className={`${buttonSmall} disabled:opacity-40`}
                disabled={currentPage === 0}
                onClick={() => setPage(currentPage - 1)}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className={`${buttonSmall} disabled:opacity-40`}
                disabled={currentPage >= pageCount - 1}
                onClick={() => setPage(currentPage + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        </Card>
      )}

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
