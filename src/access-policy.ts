// The event poster is already stored in the protected asset namespace.
export const eventPosterPath = '/protected-assets/events/kate-adamala.png';

export const memberPages = ['datasets.html', 'events.html'] as const;

export function normalizedPath(path: string): string {
  let value = path.split(/[?#]/, 1)[0];
  try { for (let i = 0; i < 3; i++) { const decoded = decodeURIComponent(value); if (decoded === value) break; value = decoded; } }
  catch { return '/protected-assets/invalid-path'; }
  return ('/' + value.replace(/\\/g, '/')).replace(/\/{2,}/g, '/').toLowerCase();
}

export function isRetiredReaderPath(path: string): boolean {
  return /^\/(resources|datascience|python|rstudio|opensource|projects)(?:\.html)?\/?$/.test(normalizedPath(path));
}

export function isRetiredReaderLink(href: string): boolean {
  try {
    const url = new URL(href, 'https://www.exeterbiosymposium.page/');
    return ['www.exeterbiosymposium.page', 'exeterbiosymposium.page', 'exeterbiosymposium.vercel.app'].includes(url.hostname) && isRetiredReaderPath(url.pathname);
  } catch { return false; }
}
// Retired reader pages stay listed so stored links to them still require sign-in.
const protectedPagePattern = /^\/(resources|datascience|python|rstudio|opensource|datasets|events)(?:[/.;]|$)/;

/** The member page a raw (not yet normalized) path belongs to, such as 'datasets', or null. */
export function protectedPageName(path: string): string | null {
  return protectedPagePattern.exec(normalizedPath(path))?.[1] ?? null;
}
export function isProtectedPath(path: string): boolean {
  const value = normalizedPath(path);
  return protectedPagePattern.test(value)
    || /^\/(protected-assets|guides)(?:\/|$)/.test(value)
    || /^\/enzyme_activity\.csv(?:[/.;]|$)/.test(value);
}
export function isMemberPage(page: string): boolean {
  return (memberPages as readonly string[]).includes(page);
}
export function isAccountPath(path: string): boolean {
  return /^\/(account|register|admin|accept-invitation)(?:[/.;]|$)/.test(normalizedPath(path));
}
export function safeReturnTo(value: string | null): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return null;
  try { const url = new URL(value, 'https://ebs.invalid'); return url.origin === 'https://ebs.invalid' && isMemberPage(url.pathname.slice(1)) ? url.pathname + url.hash : null; }
  catch { return null; }
}
