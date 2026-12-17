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
  Badge,
  Card,
  EmptyState,
  StatStrip,
} from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import {
  emptyToNull,
  numberValue,
  textValue,
} from "@/lib/admin/form-utils";
import {
  formatDateTime,
  fromJakartaInput,
  isWarrantyActive,
  toJakartaInput,
} from "@/lib/admin/format";
import type { ListState } from "@/lib/admin/list-params";
import type { OrderOption, Warranty } from "@/lib/admin/types";

type WarrantyFilter = "all" | "active" | "expired";

const STATUS_OPTIONS = [
  { value: "all", label: "Semua" },
  { value: "active", label: "Masih aktif" },
  { value: "expired", label: "Kedaluwarsa" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function daysRemaining(expiresAt: string): number {
  return Math.ceil(
    (new Date(expiresAt).getTime() - Date.now()) / DAY_MS,
  );
}

export function WarrantyManager({
  warranties,
  stats,
  state,
  statusFilter,
  canManage,
  canDelete,
}: {
  warranties: Warranty[];
  stats: {
    total: number;
    active: number;
    expired: number;
    without_warranty: number;
  };
  state: ListState;
  statusFilter: WarrantyFilter;
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Warranty | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Warranty | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderOptions, setOrderOptions] = useState<OrderOption[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const filters = {
    status: statusFilter === "all" ? undefined : statusFilter,
  };

  useEffect(() => {
    if (!showForm || editing) return;
    let active = true;
    const term = orderSearch.trim();
    const timer = setTimeout(
      () => {
        const query = `/api/admin/warranties/candidates?limit=50${term ? `&search=${encodeURIComponent(term)}` : ""}`;
        void apiRequest<{ items: OrderOption[] }>(query).then((result) => {
          if (!active) return;
          if (result.ok) {
            setOrderOptions(result.data.items);
            setOptionsError(null);
            setOptionsLoaded(true);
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
  }, [showForm, editing, orderSearch]);

  function openCreate() {
    setEditing(null);
    setError(null);
    setOptionsError(null);
    setOptionsLoaded(false);
    setOrderSearch("");
    setOrderOptions([]);
    setFormKey((value) => value + 1);
    setShowForm(true);
    requestAnimationFrame(() => {
      document.getElementById("warranty-form")?.scrollIntoView({ block: "start" });
    });
  }

  function openEdit(warranty: Warranty) {
    setEditing(warranty);
    setError(null);
    setFormKey((value) => value + 1);
    setShowForm(true);
    requestAnimationFrame(() => {
      document.getElementById("warranty-form")?.scrollIntoView({ block: "start" });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const startsAt = fromJakartaInput(textValue(form.get("starts_at")));

    const base = {
      duration_days: numberValue(form.get("duration_days"), 0),
      terms: emptyToNull(form.get("terms")),
      ...(startsAt ? { starts_at: startsAt } : {}),
    };

    const payload = editing
      ? base
      : { ...base, order_id: textValue(form.get("order_id")) };

    const result = await apiRequest<Warranty>(
      editing ? `/api/admin/warranties/${editing.id}` : "/api/admin/warranties",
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
      editing ? "Perubahan garansi disimpan." : "Garansi baru ditambahkan.",
    );
    setShowForm(false);
    setEditing(null);
    router.refresh();
  }

  async function handleDelete(warranty: Warranty) {
    setBusyId(warranty.id);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/warranties/${warranty.id}`,
      { method: "DELETE" },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }

    setPendingDelete(null);
    toast.success(
      `Garansi ${warranty.order?.ticket_number ?? "order ini"} dihapus.`,
    );
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total garansi", value: stats.total },
          { label: "Masih aktif", value: stats.active, tone: "success" },
          { label: "Kedaluwarsa", value: stats.expired, tone: "danger" },
          {
            label: "Order belum bergaransi",
            value: stats.without_warranty,
            hint: "Siap dibuatkan garansi",
          },
        ]}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <ListSearch
            path="/admin/garansi"
            state={state}
            filters={filters}
            placeholder="Cari tiket, pelanggan, atau ketentuan…"
          />
          <ListSelect
            path="/admin/garansi"
            state={state}
            filters={filters}
            name="status"
            label="Status garansi"
            value={statusFilter}
            options={STATUS_OPTIONS}
          />
        </div>
        {canManage ? (
          <button type="button" onClick={openCreate} className={buttonPrimary}>
            Tambah garansi
          </button>
        ) : null}
      </div>

      {showForm && canManage ? (
        <div id="warranty-form">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[color:var(--bjork-text)]">
                  {editing ? "Ubah garansi" : "Garansi baru"}
                </h2>
                <p className="text-xs text-[color:var(--bjork-text-muted)]">
                  Tanggal berakhir = tanggal mulai + durasi hari.
                </p>
              </div>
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
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {editing ? (
                  <Field label="Order">
                    <input
                      className={`${inputClass} opacity-70`}
                      value={editing.order?.ticket_number ?? ""}
                      readOnly
                      disabled
                    />
                  </Field>
                ) : (
                  <>
                    <Field label="Cari order" hint="Ketik nomor tiket atau nama pelanggan.">
                      <input
                        type="search"
                        value={orderSearch}
                        onChange={(event) => setOrderSearch(event.target.value)}
                        placeholder="Tiket atau nama pelanggan…"
                        aria-label="Cari order"
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Order servis">
                      <select
                        name="order_id"
                        className={inputClass}
                        required
                        defaultValue=""
                      >
                        <option value="" disabled>
                          {optionsLoaded && orderOptions.length === 0
                            ? "Tidak ada order tanpa garansi yang cocok"
                            : "Pilih order"}
                        </option>
                        {orderOptions.map((order) => (
                          <option key={order.id} value={order.id}>
                            {order.ticket_number}
                            {order.customer?.full_name
                              ? ` · ${order.customer.full_name}`
                              : ""}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </>
                )}

                <Field label="Durasi (hari)">
                  <input
                    name="duration_days"
                    type="number"
                    min={1}
                    max={3650}
                    step={1}
                    required
                    className={inputClass}
                    defaultValue={editing?.duration_days ?? 30}
                  />
                </Field>

                <Field
                  label="Mulai"
                  hint={
                    editing
                      ? "Ubah bila garansi diperpanjang."
                      : "Kosongkan = mulai sekarang."
                  }
                >
                  <input
                    name="starts_at"
                    type="datetime-local"
                    className={inputClass}
                    defaultValue={
                      editing ? toJakartaInput(editing.starts_at) : ""
                    }
                  />
                </Field>

                <Field label="Ketentuan (opsional)">
                  <input
                    name="terms"
                    className={inputClass}
                    maxLength={1000}
                    defaultValue={editing?.terms ?? ""}
                    placeholder="Contoh: tidak termasuk kerusakan akibat cairan"
                  />
                </Field>
              </div>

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

      {warranties.length === 0 ? (
        <EmptyState
          title="Belum ada garansi"
          description="Tambahkan garansi untuk order servis yang sudah selesai dikerjakan."
        />
      ) : (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Pelanggan</th>
                  <th className="px-4 py-3 font-semibold">Durasi</th>
                  <th className="px-4 py-3 font-semibold">Mulai</th>
                  <th className="px-4 py-3 font-semibold">Berakhir</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Ketentuan</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {warranties.map((warranty) => {
                  const active = isWarrantyActive(warranty.expires_at);
                  const remaining = daysRemaining(warranty.expires_at);
                  return (
                    <tr key={warranty.id} className="border-t border-[color:var(--bjork-border)]">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-[color:var(--blk-accent-ink)]">
                        {warranty.order?.ticket_number ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-[color:var(--bjork-text)]">
                        {warranty.order?.customer?.full_name ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[color:var(--bjork-text-muted)]">
                        {warranty.duration_days} hari
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                        {formatDateTime(warranty.starts_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                        {formatDateTime(warranty.expires_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge tone={active ? "green" : "red"}>
                          {active ? "Aktif" : "Kedaluwarsa"}
                        </Badge>
                        {active ? (
                          <span className="mt-1 block text-[11px] text-[color:var(--bjork-text-muted)]">
                            sisa {Math.max(remaining, 0)} hari
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[16rem] px-4 py-3 text-[color:var(--bjork-text-muted)]">
                        {warranty.terms ?? "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          {canManage ? (
                            <button
                              type="button"
                              className={buttonSmall}
                              onClick={() => openEdit(warranty)}
                            >
                              Ubah
                            </button>
                          ) : null}
                          {canDelete ? (
                            <button
                              type="button"
                              className={buttonSmallDanger}
                              disabled={busyId === warranty.id}
                              onClick={() => setPendingDelete(warranty)}
                            >
                              {busyId === warranty.id ? "…" : "Hapus"}
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Pager
        path="/admin/garansi"
        state={state}
        total={stats.total}
        filters={filters}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Hapus garansi untuk ${pendingDelete?.order?.ticket_number ?? "order ini"}?`}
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
