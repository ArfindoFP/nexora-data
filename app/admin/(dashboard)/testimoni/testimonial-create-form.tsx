"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import {
  Field,
  FormActions,
  FormError,
  buttonPrimary,
  inputClass,
} from "@/components/admin/form-controls";
import { TestimonialPhotoPicker, type AvatarDraft } from "@/components/admin/testimonial-photo-picker";
import { useToast } from "@/components/admin/toast";
import { apiRequest } from "@/lib/admin/client-api";
import {
  rollbackAdminImage,
  uploadAdminImage,
} from "@/lib/admin/client-upload";
import type { Testimonial } from "@/lib/admin/types";

/** Tempel ulasan yang disalin dari Google Maps; langsung disetujui dan tayang. */
export function TestimonialCreateForm() {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [rating, setRating] = useState("5");
  const [reviewDate, setReviewDate] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [message, setMessage] = useState("");
  const [avatarDraft, setAvatarDraft] = useState<AvatarDraft>({
    url: null,
    file: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    let uploadedUrl: string | null = null;
    let avatarUrl = avatarDraft.url;
    if (avatarDraft.file) {
      const upload = await uploadAdminImage(
        "/api/admin/testimonials/upload",
        avatarDraft.file,
      );
      if (!upload.ok) {
        setBusy(false);
        setError(upload.message);
        return;
      }
      uploadedUrl = upload.url;
      avatarUrl = upload.url;
    }

    const result = await apiRequest<Testimonial>("/api/admin/testimonials", {
      method: "POST",
      body: JSON.stringify({
        customer_name: name.trim(),
        rating: Number(rating),
        message: message.trim(),
        ...(sourceUrl.trim() ? { source_url: sourceUrl.trim() } : {}),
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        ...(reviewDate ? { created_at: reviewDate } : {}),
      }),
    });

    if (!result.ok) {
      if (uploadedUrl) {
        await rollbackAdminImage("/api/admin/testimonials/upload", uploadedUrl);
      }
      setBusy(false);
      setError(result.message);
      return;
    }

    setBusy(false);
    toast.success("Testimoni Google ditambahkan.");
    setName("");
    setRating("5");
    setReviewDate("");
    setSourceUrl("");
    setMessage("");
    setAvatarDraft({ url: null, file: null });
    router.refresh();
  }

  return (
    <form className="space-y-3" onSubmit={handleSubmit}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Nama di Google">
          <input
            className={inputClass}
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Rating">
          <select
            className={inputClass}
            value={rating}
            onChange={(event) => setRating(event.target.value)}
          >
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} bintang
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tanggal ulasan" hint="Opsional. Kosong = hari ini.">
          <input
            type="date"
            className={inputClass}
            value={reviewDate}
            onChange={(event) => setReviewDate(event.target.value)}
          />
        </Field>
      </div>

      <Field
        label="Tautan ulasan Google"
        hint="Opsional, hanya untuk tombol “Lihat di Google”. Salin dari Google Maps."
      >
        <input
          type="url"
          className={inputClass}
          placeholder="https://maps.app.goo.gl/..."
          value={sourceUrl}
          onChange={(event) => setSourceUrl(event.target.value)}
        />
      </Field>

      <Field
        label="Foto pelanggan"
        hint="Opsional. Unggah berkas (maks 5 MB) atau tempel URL foto profil Google."
      >
        <TestimonialPhotoPicker
          draft={avatarDraft}
          onChange={setAvatarDraft}
          onError={setError}
          disabled={busy}
        />
      </Field>

      <Field label="Isi ulasan">
        <textarea
          className={`${inputClass} min-h-24`}
          required
          minLength={10}
          maxLength={2000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </Field>

      <FormError message={error} />

      <FormActions>
        <button type="submit" className={buttonPrimary} disabled={busy}>
          {busy ? "Menyimpan…" : "Simpan testimoni"}
        </button>
      </FormActions>
    </form>
  );
}