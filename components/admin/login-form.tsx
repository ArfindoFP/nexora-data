"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  buttonPrimary,
  Field,
  FormError,
  inputClass,
} from "@/components/admin/form-controls";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    setBusy(true);

    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { error?: { message?: string } }
        | null;

      if (!response.ok) {
        setError(
          payload?.error?.message ??
            `Login gagal diproses server (HTTP ${response.status}). Periksa email dan password lalu coba lagi.`,
        );
        setBusy(false);
        return;
      }

      setSuccess("Berhasil masuk. Mengalihkan ke dashboard…");
      await new Promise((resolve) => setTimeout(resolve, 600));
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Gagal menghubungi server. Periksa koneksi lalu coba login lagi.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Email">
        <input
          className={inputClass}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>

      <Field label="Password">
        <input
          className={inputClass}
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <FormError message={error} />

      {success ? (
        <p role="status" className="text-sm text-[color:var(--blk-success)]">
          {success}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className={`${buttonPrimary} w-full`}>
        {busy ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}
