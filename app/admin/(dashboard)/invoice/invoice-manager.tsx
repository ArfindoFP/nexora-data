"use client";

import Link from "next/link";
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
  formatRupiahInput,
  inputClass,
} from "@/components/admin/form-controls";
import { ListSearch, ListSelect } from "@/components/admin/list-controls";
import { Pager } from "@/components/admin/pager";
import {
  Card,
  EmptyState,
  InvoiceStatusBadge,
  StatStrip,
} from "@/components/admin/ui";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import {
  emptyToNull,
  textValue,
} from "@/lib/admin/form-utils";
import {
  formatDateTime,
  formatRupiah,
  fromJakartaInput,
  invoiceStatusLabels,
  parseRibuan,
} from "@/lib/admin/format";
import type { ListState } from "@/lib/admin/list-params";
import type {
  Invoice,
  InvoiceStatus,
  OrderOption,
} from "@/lib/admin/types";

const STATUSES = Object.keys(invoiceStatusLabels) as InvoiceStatus[];

const STATUS_OPTIONS = [
  { value: "all", label: "Semua status" },
  ...STATUSES.map((status) => ({
    value: status,
    label: invoiceStatusLabels[status],
  })),
];

export function InvoiceManager({
  invoices,
  stats,
  state,
  statusFilter,
  canManage,
  canDelete,
}: {
  invoices: Invoice[];
  stats: {
    total: number;
    draft: number;
    unpaid: number;
    outstanding: number;
  };
  state: ListState;
  statusFilter: "all" | InvoiceStatus;
  canManage: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [showForm, setShowForm] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Invoice | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderOptions, setOrderOptions] = useState<OrderOption[]>([]);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const filters = {
    status: statusFilter === "all" ? undefined : statusFilter,
  };

  useEffect(() => {
    if (!showForm) return;
    let active = true;
    const term = orderSearch.trim();
    const timer = setTimeout(
      () => {
        const query = `/api/admin/invoices/candidates?limit=50${term ? `&search=${encodeURIComponent(term)}` : ""}`;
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
  }, [showForm, orderSearch]);

  function openCreate() {
    setError(null);
    setOptionsError(null);
    setOptionsLoaded(false);
    setOrderSearch("");
    setOrderOptions([]);
    setFormKey((value) => value + 1);
    setShowForm(true);
    requestAnimationFrame(() => {
      document.getElementById("invoice-form")?.scrollIntoView({ block: "start" });
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    const form = new FormData(event.currentTarget);
    const payload = {
      order_id: textValue(form.get("order_id")),
      discount_amount: parseRibuan(textValue(form.get("discount_amount"))),
      due_at: fromJakartaInput(textValue(form.get("due_at"))),
      notes: emptyToNull(form.get("notes")),
    };

    const result = await apiRequest<Invoice>("/api/admin/invoices", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    toast.success(`Invoice ${result.data.invoice_number} dibuat.`);
    setShowForm(false);
    router.refresh();
  }

  async function handleDelete(invoice: Invoice) {
    setBusyId(invoice.id);
    const result = await apiRequest<{ deleted: boolean }>(
      `/api/admin/invoices/${invoice.id}`,
      { method: "DELETE" },
    );
    setBusyId(null);

    if (!result.ok) {
      toast.error(result.message);
      setPendingDelete(null);
      return;
    }

    setPendingDelete(null);
    toast.success(`Invoice ${invoice.invoice_number} dihapus.`);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <StatStrip
        items={[
          { label: "Total invoice", value: stats.total },
          { label: "Draft", value: stats.draft, tone: "warning" },
          { label: "Belum lunas", value: stats.unpaid, tone: "accent" },
          {
            label: "Sisa tagihan",
            value: formatRupiah(stats.outstanding),
            hint: "Dari semua invoice",
          },
        ]}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <ListSearch
            path="/admin/invoice"
            state={state}
            filters={filters}
            placeholder="Cari nomor invoice, tiket, pelanggan…"
          />
          <ListSelect
            path="/admin/invoice"
            state={state}
            filters={filters}
            name="status"
            label="Status invoice"
            value={statusFilter}
            options={STATUS_OPTIONS}
          />
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={openCreate}
            className={buttonPrimary}
          >
            Invoice baru
          </button>
        ) : null}
      </div>

      {showForm && canManage ? (
        <div id="invoice-form">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[color:var(--bjork-text)]">
                  Invoice baru
                </h2>
                <p className="text-xs text-[color:var(--bjork-text-muted)]">
                  Nomor invoice dibuat otomatis. Satu order hanya boleh punya
                  satu invoice.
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
                        ? "Tidak ada order tanpa invoice yang cocok"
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

                <Field label="Diskon (Rp)">
                  <input
                    name="discount_amount"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    className={inputClass}
                    defaultValue=""
                    placeholder="0"
                    onChange={formatRupiahInput}
                  />
                </Field>

                <Field label="Jatuh tempo (opsional)">
                  <input
                    name="due_at"
                    type="datetime-local"
                    className={inputClass}
                  />
                </Field>
              </div>

              <Field label="Catatan (opsional)">
                <textarea
                  name="notes"
                  rows={2}
                  maxLength={1000}
                  className={inputClass}
                  placeholder="Contoh: pembayaran paling lambat 7 hari setelah invoice."
                />
              </Field>

              <FormError message={error} />

              <FormActions>
                <button type="submit" disabled={busy} className={buttonPrimary}>
                  {busy ? "Menyimpan…" : "Buat invoice"}
                </button>
              </FormActions>
            </form>
          </Card>
        </div>
      ) : null}

      {invoices.length === 0 ? (
        <EmptyState
          title="Belum ada invoice"
          description="Buat invoice dari order servis yang sudah selesai atau sedang dikerjakan."
        />
      ) : (
        <Card className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-[0.14em] text-[color:var(--bjork-text-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Invoice</th>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Total</th>
                  <th className="px-4 py-3 font-semibold">Dibayar</th>
                  <th className="px-4 py-3 font-semibold">Sisa</th>
                  <th className="px-4 py-3 font-semibold">Terbit</th>
                  <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => {
                  const remaining = invoice.total_amount - invoice.paid_amount;
                  return (
                    <tr key={invoice.id} className="border-t border-[color:var(--bjork-border)]">
                      <td className="whitespace-nowrap px-4 py-3">
                        <Link
                          href={`/admin/invoice/${invoice.id}`}
                          className="font-mono text-xs text-[color:var(--blk-accent-ink)] hover:text-[color:var(--bjork-text)]"
                        >
                          {invoice.invoice_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-[color:var(--bjork-text)]">
                          {invoice.order?.ticket_number ?? "—"}
                        </p>
                        <p className="text-xs text-[color:var(--bjork-text-muted)]">
                          {invoice.order?.customer?.full_name ?? ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <InvoiceStatusBadge status={invoice.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[color:var(--bjork-text-muted)]">
                        {formatRupiah(invoice.total_amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[color:var(--bjork-text-muted)]">
                        {formatRupiah(invoice.paid_amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={
                            remaining > 0
                              ? "text-[color:var(--blk-warning)]"
                              : "text-[color:var(--blk-success)]"
                          }
                        >
                          {formatRupiah(Math.max(remaining, 0))}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[color:var(--bjork-text-muted)]">
                        {formatDateTime(invoice.issued_at)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Link
                            href={`/admin/invoice/${invoice.id}`}
                            className={buttonSmall}
                          >
                            Detail
                          </Link>
                          {canDelete ? (
                            <button
                              type="button"
                              className={buttonSmallDanger}
                              disabled={busyId === invoice.id}
                              onClick={() => setPendingDelete(invoice)}
                            >
                              {busyId === invoice.id ? "…" : "Hapus"}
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
        path="/admin/invoice"
        state={state}
        total={stats.total}
        filters={filters}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        title={`Hapus invoice ${pendingDelete?.invoice_number ?? ""}?`}
        description="Pembayaran dan item terkait juga harus sudah dihapus."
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
