import { buildQrSvg } from "@/lib/admin/qr-svg";
import { qrTrackingUrl } from "@/lib/site";

/** QR cek status servis untuk nota cetak (22 mm thermal, 30 mm half A4). */
export function NotaQr({ ticketNumber }: { ticketNumber: string }) {
  return (
    <div className="break-inside-avoid text-center">
      <div
        className="mx-auto size-[22mm] [&>svg]:size-full group-data-[paper=a5]:size-[30mm]"
        // SVG dibuat helper internal dari teks QR, bukan input pengguna.
        dangerouslySetInnerHTML={{
          __html: buildQrSvg(qrTrackingUrl(ticketNumber)),
        }}
      />
      <p className="mt-1 text-[9px]">Scan untuk cek status servis</p>
    </div>
  );
}
