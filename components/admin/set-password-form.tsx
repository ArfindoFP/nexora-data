"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  buttonPrimary,
  Field,
  FormError,
  inputClass,
} from "@/components/admin/form-controls";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export function SetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    if (password !== confirm) {
      setError(
        "Konfirmasi password tidak sama. Ketik ulang password yang sama lalu simpan lagi.",
      );
      return;
    }

    setBusy(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });

      if (updateError) {
        const code = String(
          "code" in updateError ? (updateError.code ?? "") : "",
        );
        const message =
          code === "weak_password"
            ? "Password terlalu lemah. Gunakan minimal 8 karakter yang sulit ditebak lalu simpan lagi."
            : code === "same_password"
              ? "Password baru masih sama dengan password lama. Gunakan password lain lalu simpan lagi."
              : "Gagal menyimpan password karena server menolak permintaan. Periksa password lalu coba lagi; bila berulang, hubungi pengembang.";
        setError(message);
        setBusy(false);
        return;
      }

      setSuccess("Password disimpan. Mengalihkan ke dashboard…");
      await new Promise((resolve) => setTimeout(resolve, 600));
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Gagal menghubungi server. Periksa koneksi lalu coba simpan lagi.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field label="Password baru" hint="Minimal 8 karakter.">
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </Field>

      <Field label="Ulangi password">
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={72}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </Field>

      <FormError message={error} />

      {success ? (
        <p role="status" className="text-sm text-[color:var(--blk-success)]">
          {success}
        </p>
      ) : null}

      <button type="submit" disabled={busy} className={`${buttonPrimary} w-full`}>
        {busy ? "Menyimpan…" : "Simpan password"}
      </button>
    </form>
  );
}
