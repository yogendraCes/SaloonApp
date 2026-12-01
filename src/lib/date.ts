/**
 * Returns YYYY-MM-DD in the local timezone (avoids UTC day shifting for IST users).
 */
export function getLocalDateISO(date: Date = new Date()): string {
  return date.toLocaleDateString('en-CA');
}

/**
 * Returns the short weekday name (e.g. 'Mon', 'Tue') for a YYYY-MM-DD string.
 */
export function getWeekdayShort(dateISO: string): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const local = new Date(y, m - 1, d);
  return local.toLocaleDateString('en-US', { weekday: 'short' });
}
