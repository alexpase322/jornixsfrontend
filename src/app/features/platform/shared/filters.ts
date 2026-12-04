/** Filters kept in the address. Anybody can write anything there: what is not valid is no filter. */

export function idParam(value: string | null): number | null {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function dateParam(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return '';
  }
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : '';
}

/** The first day of a range is after the last one. */
export function isBackwards(from: string, to: string): boolean {
  return !!from && !!to && from > to;
}
