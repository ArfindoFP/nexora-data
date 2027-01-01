/**
 * Kirim email alert ke owner via Resend (tanpa dependency tambahan).
 */

import { alertLabel, alertDescription, type SecurityAlert } from "./security-monitor";

type EmailResponse = { ok: boolean; error?: string };

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Kirim email alert security ke owner.
 * Kalau env tidak terisi, return `ok: false` tanpa throw (silent skip).
 */
export async function sendSecurityAlertEmail(
  alert: SecurityAlert,
): Promise<EmailResponse> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  const from = process.env.ALERT_EMAIL_FROM ?? "onboarding@resend.dev";

  if (!apiKey || !to) {
    // env kosong → skip email tanpa error
    return { ok: false, error: "RESEND_API_KEY atau ALERT_EMAIL_TO kosong" };
  }

  const safeIpOrKey = escapeHtml(alert.ip ?? alert.key);
  const description = alertDescription(alert.type);

  const subject = `[SECURITY] ${alertLabel(alert.type)} — ${safeIpOrKey}`;
  const html = `
    <h2>🚨 Alert Keamanan Nexora Data</h2>
    <p><strong>Jenis:</strong> ${alertLabel(alert.type)}</p>
    <p>${description}</p>
    <p><strong>IP/Key:</strong> ${safeIpOrKey}</p>
    <p><strong>Jumlah percobaan:</strong> ${alert.count}</p>
    <p><strong>Severity:</strong> ${alert.severity}</p>
    <hr />
    <p><strong>Aksi yang bisa diambil:</strong></p>
    <ul>
      <li>Cek Vercel Firewall: <a href="https://vercel.com">Dashboard Vercel</a></li>
      <li>Blokir IP ${safeIpOrKey} jika terus mencoba</li>
      <li>Cek audit log di dashboard admin untuk detail</li>
    </ul>
    <p><small>Alert ini otomatis dari sistem monitoring Nexora Data.</small></p>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to, subject, html }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, error: `Resend API error: ${res.status} ${errText}` };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: `Network error: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
