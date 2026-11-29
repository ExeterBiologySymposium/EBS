import { validFolderLink } from './folder-link';

export type ImportAccount = { userId: string; name: string; identifier: string };
type ImportSource = { line: number; identity: string };
type ImportProblem = 'malformed' | 'missing' | 'invalid' | 'unmatched' | 'ambiguous' | 'duplicate';
export type ImportMatch = ImportSource & { status: 'ready'; url: string; account: ImportAccount };
export type ImportRow = ImportMatch | (ImportSource & { status: ImportProblem; url?: string; account?: ImportAccount });

const normalize = (value: string) => value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
const plainText = (value: string) => value.trim().replace(/^\*\*(.*?)\*\*$/u, '$1')
  .replace(/&(?:nbsp|#160|#32|#x20);/gi, ' ').replace(/&amp;/gi, '&').trim();

export function previewDocumentImport(input: string, roster: ImportAccount[]): ImportRow[] {
  const accounts = new Map<string, Map<string, ImportAccount>>();
  for (const account of roster) {
    for (const value of [account.name, account.identifier]) {
      const key = normalize(value);
      if (!key) continue;
      const group = accounts.get(key) ?? new Map();
      group.set(account.userId, account);
      accounts.set(key, group);
    }
  }

  const rows: ImportRow[] = [];
  const counts = new Map<string, number>();
  for (const [index, raw] of input.split(/\r?\n/u).entries()) {
    const line = index + 1;
    if (!raw.trim()) continue;
    const parts = raw.includes('\t') ? raw.split('\t')
      : raw.trim().replace(/^\||\|$/gu, '').split('|');
    if (parts.length !== 2) { rows.push({ line, identity: '', status: 'malformed' }); continue; }
    const [identity, link] = parts.map(plainText);
    if (parts.every(part => /^\s*:?-{2,}:?\s*$/u.test(part))) continue;
    if (/^(?:participant(?: name)?|name(?: or email)?|email)$/iu.test(identity)
      && /^(?:research document(?: (?:link|url))?|url|link)$/iu.test(link)) continue;

    const source = { line, identity };
    if (!identity) { rows.push({ ...source, status: 'malformed' }); continue; }
    if (/^(?:n\/a|none|[-–—])?$/iu.test(link)) { rows.push({ ...source, status: 'missing' }); continue; }
    const target = /^\[[^\]]+\]\((.+)\)$/u.exec(link)?.[1] ?? link;
    const url = validFolderLink(target.replace(/^<(.+)>$/u, '$1').replace(/\\&/gu, '&'));
    if (!url) { rows.push({ ...source, status: 'invalid' }); continue; }

    const matches = accounts.get(normalize(identity));
    if (!matches || matches.size !== 1) {
      rows.push({ ...source, status: matches ? 'ambiguous' : 'unmatched', url });
      continue;
    }
    const [account] = matches.values();
    counts.set(account.userId, (counts.get(account.userId) ?? 0) + 1);
    rows.push({ ...source, status: 'ready', url, account });
  }
  return rows.map(row => row.status === 'ready' && (counts.get(row.account.userId) ?? 0) > 1
    ? { ...row, status: 'duplicate' } : row);
}
