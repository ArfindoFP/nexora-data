/**
 * Pembungkus gambar hero. Sengaja tanpa animasi agar gambar LCP dilukis
 * langsung dari HTML tanpa menunggu JavaScript.
 */
export function HeroImageReveal({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}
