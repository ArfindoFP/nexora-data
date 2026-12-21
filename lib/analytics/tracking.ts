/** Hanya situs publik yang dilacak; area admin dan gerbang sambutan tidak. */
export function isTrackedPath(pathname: string): boolean {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return false;
  if (pathname === "/selamat-datang" || pathname.startsWith("/selamat-datang/")) {
    return false;
  }
  return true;
}
