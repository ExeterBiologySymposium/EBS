export const symposiumVenue = 'Phillips Exeter Academy — Phelps Lobby and Grainger.';
/** Applications close at midnight Eastern at the end of `date`; `closesAt` is that instant and drives the gate. */
export const studentRegistrationDeadline = { date: '2026-12-11', label: 'December 11, 2026', closesAt: '2026-12-12T05:00:00Z' };

export const researchQuestionDeadline = { date: '2026-12-18', label: 'Friday, December 18, 2026', shortLabel: 'December 18, 2026' };

export type ScheduleRow = { time: string; event: string; location: string };

/** Orientation, welcome and keynote rows. Also the defaults in content/copy/schedule.ts, whose stored values must not change. */
export const openingRows: readonly Readonly<ScheduleRow>[] = [
  { time: '9:00 – 9:10 AM', event: 'Symposium Orientation & Logistics', location: 'Grainger' },
  { time: '9:10 – 9:15 AM', event: 'Faculty Welcome Address', location: 'Grainger' },
  { time: '9:15 – 10:15 AM', event: 'Opening Keynote Presentation', location: 'Grainger' },
];
const opening = () => openingRows.map(row => ({ ...row }));

export function ensureKeynote(rows: ScheduleRow[]): ScheduleRow[] {
  if (rows.some(row => row.event.trim().toLowerCase().includes('keynote'))) return rows;
  const alignOpeningTimes = (schedule: ScheduleRow[]) => schedule.map(row => {
    const event = row.event.trim().toLowerCase();
    if (event.includes('morning poster')) return { ...row, time: '10:15 AM – 12:15 PM' };
    if (event === 'lunch') return { ...row, time: '12:15 – 1:15 PM' };
    if (event.includes('afternoon poster')) return { ...row, time: '1:15 – 2:45 PM' };
    if (event.includes('cleanup')) return { ...row, time: '2:45 – 3:15 PM' };
    if (event.includes('closing')) return { ...row, time: '3:15 – 3:45 PM' };
    return row;
  });
  const openingIndex = rows.findIndex(row => row.event.trim().toLowerCase().includes('opening'));
  if (openingIndex >= 0) {
    return alignOpeningTimes([
      ...rows.slice(0, openingIndex),
      ...opening(),
      ...rows.slice(openingIndex + 1)
    ]);
  }
  return alignOpeningTimes([...opening(), ...rows]);
}

export function scheduleLocation(location: string) {
  return location.replace(/\b(?:Forum|New Dining Hall)\b/gi, 'Grainger');
}
