import { Link } from '../ui/Link';
import { PATHS, SITE_PAGES } from '@/lib/nav';
import { LEGAL_LINKS, legalApproved } from '@/lib/seo';

/** The pages about the site itself, in every footer. The legal ones join once they are approved. Few people open them, so none is
 *  fetched ahead of a press. */
export function SiteLinks() {
  const links = [...SITE_PAGES.map(p => ({ path: PATHS[p.page], label: p.label })), ...(legalApproved() ? LEGAL_LINKS : [])];
  return <nav aria-label="About this site"><ul className="nx-sitelinks">{links.map(l => <li key={l.path}><Link href={l.path} prefetch={false}>{l.label}</Link></li>)}</ul></nav>;
}
