/** The company logo from settings (served by /api/logo). */
export function CompanyLogo({ path, className }: { path: string; className?: string }) {
  return (
    // A plain <img>: the logo is served by our own route, sized by CSS, and small.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/api/logo?v=${encodeURIComponent(path)}`} alt="" className={className} />
  );
}
