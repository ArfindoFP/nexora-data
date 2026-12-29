import { createSupabaseServerClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/supabase/http";

import {
  buildReportLines,
  jakartaMonthKey,
  monthBounds,
  technicianSummary,
  type ReportLine,
} from "./report";
import type { InvoiceStatus } from "./types";

type InvoiceRow = {
  invoice_number: string;
  status: InvoiceStatus;
  total_amount: number;
  issued_at: string;
  order: {
    ticket_number: string;
    customer: { full_name: string } | null;
    technician: { full_name: string } | null;
  } | null;
  items: Array<{
    quantity: number;
    unit_price: number;
    sparepart_id: string | null;
    unit_cost: number | null;
  }> | null;
};

type CompletedOrderRow = {
  total_amount: number;
  technician: { full_name: string } | null;
};

export type MonthlyReport = {
  month: string;
  lines: ReportLine[];
  invoiced: number;
  collected: number;
  cogs: number;
  grossProfit: number;
  serviceRevenue: number;
  serviceProfit: number;
  sparepartRevenue: number;
  sparepartProfit: number;
  /** Invoice yang modalnya belum tercatat (data sebelum migrasi 016). */
  uncosted: number;
  technicians: Array<{ name: string; orders: number; total: number }>;
};

/**
 * Basis angka dipisah: omzet dari invoice terbit (terkirim/lunas) pada bulan
 * itu, kas diterima dari tabel payments pada bulan itu.
 */
export async function loadMonthlyReport(
  month: string,
): Promise<{ data: MonthlyReport } | { error: string }> {
  const supabase = await createSupabaseServerClient();
  const { startIso, endIso } = monthBounds(month);

  const [invoicesResult, paymentsResult, completedResult] = await Promise.all([
    supabase
      .from("invoices")
      .select(
        "invoice_number, status, total_amount, issued_at, order:service_orders(ticket_number, customer:customers(full_name), technician:profiles!assigned_technician_id(full_name)), items:invoice_items(quantity, unit_price, sparepart_id, unit_cost)",
      )
      .in("status", ["terkirim", "lunas"])
      .gte("issued_at", startIso)
      .lt("issued_at", endIso)
      .order("issued_at", { ascending: true }),
    supabase
      .from("payments")
      .select("amount")
      .gte("paid_at", startIso)
      .lt("paid_at", endIso),
    supabase
      .from("service_orders")
      .select(
        "total_amount, technician:profiles!assigned_technician_id(full_name)",
      )
      .not("assigned_technician_id", "is", null)
      .gte("completed_at", startIso)
      .lt("completed_at", endIso),
  ]);

  const failed =
    invoicesResult.error ?? paymentsResult.error ?? completedResult.error;
  if (failed) {
    return {
      error:
        dbErrorMessage({ message: failed.message, code: failed.code }) ??
        "Laporan bulan ini gagal dimuat dari database. Muat ulang halaman laporan lalu coba lagi.",
    };
  }

  const lines = buildReportLines(
    ((invoicesResult.data ?? []) as unknown as InvoiceRow[]).map((row) => ({
      invoiceNumber: row.invoice_number,
      issuedAt: row.issued_at,
      status: row.status,
      totalAmount: Number(row.total_amount),
      ticketNumber: row.order?.ticket_number ?? null,
      customerName: row.order?.customer?.full_name ?? null,
      technicianName: row.order?.technician?.full_name ?? null,
      items: (row.items ?? []).map((item) => ({
        quantity: item.quantity,
        unitPrice: Number(item.unit_price ?? 0),
        sparepartId: item.sparepart_id,
        unitCost: item.unit_cost === null ? null : Number(item.unit_cost),
      })),
    })),
  );

  const invoiced = lines.reduce((total, line) => total + line.totalAmount, 0);
  const known = lines.filter((line) => line.profit !== null);
  const cogs = known.reduce((total, line) => total + (line.cost ?? 0), 0);
  const serviceRevenue = lines.reduce(
    (total, line) => total + line.serviceRevenue,
    0,
  );
  const serviceProfit = lines.reduce(
    (total, line) => total + line.serviceProfit,
    0,
  );
  const sparepartRevenue = lines.reduce(
    (total, line) => total + line.sparepartRevenue,
    0,
  );
  const sparepartProfit = lines.reduce(
    (total, line) => total + (line.sparepartProfit ?? 0),
    0,
  );
  const collected = (paymentsResult.data ?? []).reduce(
    (total, payment) => total + Number(payment.amount),
    0,
  );

  return {
    data: {
      month,
      lines,
      invoiced,
      collected,
      cogs,
      grossProfit: known.reduce((total, line) => total + (line.profit ?? 0), 0),
      serviceRevenue,
      serviceProfit,
      sparepartRevenue,
      sparepartProfit,
      uncosted: lines.length - known.length,
      technicians: technicianSummary(
        ((completedResult.data ?? []) as unknown as CompletedOrderRow[]).map(
          (row) => ({
            technicianName: row.technician?.full_name ?? null,
            totalAmount: Number(row.total_amount),
          }),
        ),
      ),
    },
  };
}

/** Tahun-tahun yang punya invoice terbit; tahun berjalan ditambahkan di halaman. */
export async function loadReportYears(): Promise<number[]> {
  const supabase = await createSupabaseServerClient();
  const [earliest, latest] = await Promise.all([
    supabase
      .from("invoices")
      .select("issued_at")
      .in("status", ["terkirim", "lunas"])
      .order("issued_at", { ascending: true })
      .limit(1),
    supabase
      .from("invoices")
      .select("issued_at")
      .in("status", ["terkirim", "lunas"])
      .order("issued_at", { ascending: false })
      .limit(1),
  ]);

  if (earliest.error || latest.error) return [];

  const firstIso = (earliest.data?.[0] as { issued_at?: string } | undefined)
    ?.issued_at;
  const lastIso = (latest.data?.[0] as { issued_at?: string } | undefined)
    ?.issued_at;
  if (!firstIso || !lastIso) return [];

  const startYear = Number(jakartaMonthKey(new Date(firstIso)).slice(0, 4));
  const endYear = Number(jakartaMonthKey(new Date(lastIso)).slice(0, 4));
  if (!Number.isFinite(startYear) || !Number.isFinite(endYear)) return [];

  return Array.from(
    { length: endYear - startYear + 1 },
    (_, index) => endYear - index,
  );
}
