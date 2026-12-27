import { buildQrSvg } from "@/lib/admin/qr-svg";
import { cn } from "@/lib/cn";
import { qrTrackingUrl } from "@/lib/site";

/** QR cek status servis untuk nota cetak (22 mm thermal, 30 mm half A4; 24 mm bila dipadatkan). */
export function NotaQr({
  ticketNumber,
  compactA5 = false,
}: {
  ticketNumber: string;
  compactA5?: boolean;
}) {
  return (
    <div className="break-inside-avoid text-center">
      <div
        className={cn(
          "mx-auto size-[22mm] [&>svg]:size-full",
          compactA5
            ? "group-data-[paper=a5]:size-[24mm]"
            : "group-data-[paper=a5]:size-[30mm]",
        )}
        // SVG dibuat helper internal dari teks QR, bukan input pengguna.
        dangerouslySetInnerHTML={{
          __html: buildQrSvg(qrTrackingUrl(ticketNumber)),
        }}
      />
      <p className="mt-1 text-[9px]">Scan untuk cek status servis</p>
    </div>
  );
}
