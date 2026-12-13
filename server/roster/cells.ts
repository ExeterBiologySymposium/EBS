import type { Capture } from './tracker.js';

type Cell = {
  formattedValue?: string;
  hyperlink?: string;
  userEnteredValue?: { formulaValue?: string };
  textFormatRuns?: { format?: { link?: { uri?: string } } }[];
  chipRuns?: { chip?: { personProperties?: { email?: string }; richLinkProperties?: { uri?: string } } }[];
};
const text = (c?: Cell) => c?.formattedValue?.trim() ?? '';
function value(c: Cell | undefined, person = false) {
  const chips = (c?.chipRuns ?? []).flatMap((r) => (r.chip ? [r.chip] : []));
  const targets = [
    c?.hyperlink,
    ...(c?.textFormatRuns ?? []).map((r) => r.format?.link?.uri),
    ...chips.map((chip) => (person ? chip.personProperties?.email : chip.richLinkProperties?.uri)),
  ].filter(Boolean);
  if (chips.length > 1 || new Set(targets).size > 1 || (chips.length && !targets.length))
    throw Error('Conflicting chips');
  if (c?.userEnteredValue?.formulaValue && !targets.length) throw Error('Unknown link');
  return targets[0] ?? text(c);
}

// The operator supplies the complete A:E grid, including the header, and one reviewed
// evidence record for each populated row in the same capture. Never join by position alone.
export function fromCells(input: Capture & { cells: Cell[][] }): Capture {
  const [header, ...data] = input.cells;
  if (
    !['Location', 'Reseacher', 'Email', 'Mentor', 'Document Link'].every(
      (label, i) => text(header[i]) === label || (i === 1 && text(header[i]) === 'Researcher'),
    )
  )
    throw Error('Unexpected layout');
  const populated = data.filter((cells) =>
    cells
      .slice(1, 5)
      .some((c) => text(c) || c.chipRuns?.length || c.hyperlink || c.userEnteredValue?.formulaValue),
  );
  if (populated.length !== input.rows.length) throw Error('Incomplete capture');
  const rows = populated.map((cells, i) => {
    const row = input.rows[i];
    const email = value(cells[2], true).trim().toLowerCase();
    const mentor = value(cells[3], true).trim().toLowerCase();
    const link = value(cells[4]);
    if (
      text(cells[1]) !== row.name.trim() ||
      email !== row.email.trim().toLowerCase() ||
      mentor !== (row.mentor?.email ?? '').trim().toLowerCase()
    )
      throw Error('Changed identity');
    const direct = link.startsWith('https://docs.google.com/document/');
    if (row.document?.indirect) {
      if (
        direct ||
        row.document.source !== link ||
        !/^https:\/\/(?:drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/|www\.google\.com\/url\?)/.test(link)
      )
        throw Error('Invalid indirect target');
    } else if ((row.document?.url ?? '') !== (/^(n\/a|none)$/i.test(link) ? '' : link))
      throw Error('Changed document');
    return { ...row, email };
  });
  return { ...input, rows };
}
