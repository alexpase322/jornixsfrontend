const US_TIME_ZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Puerto_Rico',
];

export interface TimeZoneGroup {
  label: string;
  zones: string[];
}

/** The time zone of this browser. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
}

/** The zone to preselect: this browser's when it is a US one, otherwise none, because the team may be elsewhere. */
export function suggestedTimeZone(): string {
  const zone = browserTimeZone();
  return US_TIME_ZONES.includes(zone) ? zone : '';
}

/** Time zones to choose from, the United States first. "current" is listed even if the browser does not know it. */
export function timeZoneGroups(current?: string | null): TimeZoneGroup[] {
  const all = new Set<string>(typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []);
  all.add(browserTimeZone());
  if (current) {
    all.add(current);
  }
  return [
    { label: 'United States', zones: US_TIME_ZONES },
    { label: 'All time zones', zones: [...all].filter(zone => !US_TIME_ZONES.includes(zone)).sort() },
  ];
}
