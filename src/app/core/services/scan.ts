import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, timeout } from 'rxjs';
import { FixAction, PunchAction, ScanLocation, ScanPosition, ScanResult, ScanSign } from '../models/scan.models';

/**
 * Scan sign calls. They go to this same site (/scan-api is proxied to the API) so the cookie
 * that remembers the phone is first-party; the session token is never attached to them.
 */
@Injectable({
  providedIn: 'root'
})
export class ScanService {
  private readonly SCAN_URL = '/scan-api';
  private readonly headers = new HttpHeaders({ 'X-Jornixs-Scan': '1' });
  // A request that hangs turns into an error with a Retry button
  private readonly TIMEOUT_MS = 30000;

  constructor(private http: HttpClient) { }

  getSign(token: string): Observable<ScanSign> {
    return this.http.get<ScanSign>(this.url(token), { headers: this.headers }).pipe(timeout(this.TIMEOUT_MS));
  }

  signIn(token: string, email: string, password: string): Observable<ScanSign> {
    return this.post<ScanSign>(`${this.url(token)}/sign-in`, { email, password });
  }

  /** Links the phone with the worker session this browser already has. */
  link(token: string, jwt: string): Observable<ScanSign> {
    return this.post<ScanSign>(`${this.url(token)}/link`, {}, this.headers.set('Authorization', `Bearer ${jwt}`));
  }

  /** The API asks for the position when the step is a clock-in (code LOCATION_REQUIRED). */
  scan(token: string, scanId: string, position?: ScanPosition): Observable<ScanResult> {
    return this.post<ScanResult>(`${this.url(token)}/scan`, { scanId, position });
  }

  punch(token: string, scanId: string, action: PunchAction, position?: ScanPosition): Observable<ScanResult> {
    return this.post<ScanResult>(`${this.url(token)}/punch`, { scanId, action, position });
  }

  fix(token: string, scanId: string, timeLogId: number, action: FixAction): Observable<ScanResult> {
    return this.post<ScanResult>(`${this.url(token)}/fix`, { scanId, timeLogId, action });
  }

  sendLocation(token: string, data: ScanLocation): Observable<void> {
    return this.post<void>(`${this.url(token)}/location`, data);
  }

  private post<T>(url: string, body: unknown, headers = this.headers): Observable<T> {
    return this.http.post<T>(url, body, { headers }).pipe(timeout(this.TIMEOUT_MS));
  }

  private url(token: string): string {
    return `${this.SCAN_URL}/${encodeURIComponent(token)}`;
  }
}

/** A new id for one step of the scan (a retry of the same step reuses it). */
export function newScanId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
