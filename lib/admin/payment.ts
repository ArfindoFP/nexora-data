/** Pesan kesalahan bila total baris pembayaran melebihi sisa tagihan. */
export function paymentRowsError(
  remaining: number,
  amounts: number[],
): string | null {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (total > Math.max(remaining, 0)) {
    return "Total pembayaran melebihi sisa tagihan. Periksa kembali nominal yang dicatat.";
  }
  return null;
}
