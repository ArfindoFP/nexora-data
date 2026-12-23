import QRCode from "qrcode";

/**
 * Bangun SVG QR per blok modul (persegi solid, tanpa stroke) agar tepi blok
 * tetap tegas saat dicetak di dot matrix. URL huruf besar + ECC L dipakai
 * supaya QR tetap 25 modul (versi 2) untuk tautan cek status.
 */
export function buildQrSvg(text: string) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "L" });
  const size = modules.size;
  let d = "";

  for (let row = 0; row < size; row++) {
    let col = 0;
    while (col < size) {
      if (!modules.data[row * size + col]) {
        col++;
        continue;
      }
      const start = col;
      while (col < size && modules.data[row * size + col]) col++;
      d += `M${start} ${row}h${col - start}v1h-${col - start}z`;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" aria-label="QR cek status servis">` +
    `<path fill="#000000" d="${d}"/></svg>`
  );
}
