import { memberPages } from './access-policy';
import { pageComponents } from './page-routes';

// Built on first use: page modules can import this file indirectly, so reading pageComponents at load
// time could run before page-routes has finished evaluating.
let pages: Set<string> | undefined;
export function pageForUrl(url: URL): string | null {
  pages ??= new Set(['index.html', ...Object.keys(pageComponents), ...memberPages]);
  const page = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  return pages.has(page) ? page : null;
}
type ClickEvent = Pick<MouseEvent, 'button'|'defaultPrevented'|'metaKey'|'ctrlKey'|'shiftKey'|'altKey'>;
type ClickedLink = Pick<HTMLAnchorElement, 'href'|'target'|'hasAttribute'>;
/** An unmodified primary click on a link that opens in this tab and is not a download. */
export function plainClick(event: ClickEvent, link: Pick<ClickedLink, 'target'|'hasAttribute'>): boolean {
  return !(event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.hasAttribute('download') || (link.target && link.target !== '_self'));
}
export function eligibleLink(event: ClickEvent, link: ClickedLink, current: URL): boolean {
  if (!plainClick(event, link)) return false;
  const url = new URL(link.href, current);
  return url.origin === current.origin && pageForUrl(url) !== null && !(url.pathname === current.pathname && url.search === current.search && url.hash);
}
/** Debounces scroll-position writes: Safari throws after about 100 history.replaceState calls in a short time. */
export function scrollMemory(write: () => void, delay: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => { clearTimeout(timer); timer = undefined; };
  return {
    schedule() { cancel(); timer = setTimeout(() => { timer = undefined; write(); }, delay); },
    flush() { cancel(); write(); },
    cancel,
  };
}
export type Navigation = { page: string; url: URL; scroll: [number, number] | null };
const metadata = 'meta[name="description"],meta[name="robots"],meta[property^="og:"],meta[name^="twitter:"],link[rel="canonical"],script[type="application/ld+json"]';

export function installNavigation(commit: (navigation: Navigation) => void): () => void {
  let current = new URL(location.href);
  let pending: AbortController | null = null;
  let revision = 0;
  const previousRestoration = history.scrollRestoration;
  history.scrollRestoration = 'manual';
  const rememberScroll = () => history.replaceState({ ...history.state, ebsScroll: [scrollX, scrollY] }, '', location.href);
  rememberScroll();
  const scrollWrites = scrollMemory(() => {
    if (location.pathname === current.pathname && location.search === current.search) rememberScroll();
  }, 200);
  const trackScroll = () => scrollWrites.schedule();
  const pagehide = () => scrollWrites.flush();
  async function navigate(target: URL, pop: boolean) {
    if (pop && !window.dispatchEvent(new Event('ebs:before-pop-navigation', { cancelable: true }))) { history.pushState({ ebsScroll: [scrollX, scrollY] }, '', current); return; }
    const requestRevision = ++revision;
    pending?.abort();
    const controller = new AbortController();
    pending = controller;
    const timer = window.setTimeout(() => controller.abort(), 15000);
    const scroll = pop && Array.isArray(history.state?.ebsScroll) ? history.state.ebsScroll as [number, number] : null;
    try {
      // Fetch the actual document so server authorization and redirects still run.
      const response = await fetch(target.href, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal, headers: { Accept: 'text/html' } });
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new Error('Navigation unavailable');
      const url = new URL(response.url);
      if (!response.redirected) url.hash = target.hash;
      const page = pageForUrl(url);
      if (url.origin !== location.origin || !page) throw new Error('Unknown destination');
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (doc.body.dataset.reactPage !== page || !doc.querySelector('#root')) throw new Error('Invalid destination document');
      if (requestRevision !== revision) return;
      if (pop) history.replaceState({ ...history.state, ebsScroll: scroll }, '', url);
      else { scrollWrites.flush(); history.pushState({ ebsScroll: null }, '', url); }
      document.title = doc.title;
      document.head.querySelectorAll(metadata).forEach(node => node.remove());
      doc.head.querySelectorAll(metadata).forEach(node => document.head.appendChild(document.importNode(node, true)));
      document.body.dataset.reactPage = page;
      current = url;
      commit({ page, url, scroll });
    } catch {
      if (requestRevision !== revision) return;
      // Preserve normal browser error/redirect handling instead of rendering a guessed page.
      if (pop) location.replace(target.href); else location.assign(target.href);
    } finally { clearTimeout(timer); if (requestRevision === revision) pending = null; }
  }
  const click = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || !plainClick(event, link)) return;
    const target = new URL(link.href, location.href);
    if (target.origin === location.origin && target.pathname === current.pathname && target.search === current.search && target.hash) {
      // Native anchors must supersede any pending page transition, too.
      revision++; pending?.abort(); scrollWrites.flush(); return;
    }
    if (!eligibleLink(event, link, new URL(location.href))) return;
    event.preventDefault();
    void navigate(target, false);
  };
  const pop = () => {
    // History has already moved, so a pending write would land on the new entry. The cost: scrolling
    // in the last 200ms before Back is not saved on the entry being left (the debounce trade-off).
    scrollWrites.cancel();
    const target = new URL(location.href);
    if (target.pathname === current.pathname && target.search === current.search) {
      revision++; pending?.abort(); current = target;
      commit({ page: pageForUrl(target)!, url: target, scroll: history.state?.ebsScroll ?? null });
    } else void navigate(target, true);
  };
  document.addEventListener('click', click);
  window.addEventListener('popstate', pop);
  window.addEventListener('scroll', trackScroll, { passive: true });
  window.addEventListener('pagehide', pagehide);
  return () => {
    revision++; pending?.abort(); scrollWrites.cancel();
    document.removeEventListener('click', click); window.removeEventListener('popstate', pop);
    window.removeEventListener('scroll', trackScroll); window.removeEventListener('pagehide', pagehide);
    history.scrollRestoration = previousRestoration;
  };
}
