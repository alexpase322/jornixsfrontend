/** Reads an API timestamp (UTC without offset). */
export function parseUtc(value: string): Date {
  const hasTimeZone = /(Z|[+-]\d{2}:\d{2})$/i.test(value);
  return new Date(hasTimeZone ? value : `${value}Z`);
}

/** API timestamp to the value of a datetime-local field, in the device's time zone. */
export function utcToLocalInput(value: string): string {
  const date = parseUtc(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Value of a datetime-local field to what the API expects: UTC without offset, YYYY-MM-DDTHH:mm:ss. */
export function localInputToUtc(value: string): string {
  return new Date(value).toISOString().slice(0, 19);
}

/** API timestamp as date and time in the device's time zone. */
export function formatUtcDateTime(value: string | null | undefined): string {
  if (!value) {
    return '--';
  }
  const date = parseUtc(value);
  if (Number.isNaN(date.getTime())) {
    return '--';
  }
  return date.toLocaleString('en-US', {
    month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}
