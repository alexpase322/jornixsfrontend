export interface WorkLocation {
  id: number;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
}

export interface CreateOrUpdateLocationRequest {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
}

/** Scan sign of a workplace. url is null until it is created. */
export interface LocationSign {
  url: string | null;
  createdAt: string | null;
  timeZone: string | null;
}
