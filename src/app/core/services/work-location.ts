import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { WorkLocation, CreateOrUpdateLocationRequest, LocationSign } from '../models/work-location.models';

@Injectable({
  providedIn: 'root'
})
export class WorkLocationService {
  private readonly LOCATIONS_URL = `${environment.apiUrl}/admin/work-locations`;

  constructor(private http: HttpClient) { }

  getLocations(): Observable<WorkLocation[]> {
    return this.http.get<WorkLocation[]>(this.LOCATIONS_URL);
  }

  createLocation(data: CreateOrUpdateLocationRequest): Observable<WorkLocation> {
    return this.http.post<WorkLocation>(this.LOCATIONS_URL, data);
  }

  updateLocation(id: number, data: CreateOrUpdateLocationRequest): Observable<WorkLocation> {
    return this.http.put<WorkLocation>(`${this.LOCATIONS_URL}/${id}`, data);
  }

  deleteLocation(id: number): Observable<void> {
    return this.http.delete<void>(`${this.LOCATIONS_URL}/${id}`);
  }

  getLocationById(id: number): Observable<WorkLocation> {
    return this.http.get<WorkLocation>(`${this.LOCATIONS_URL}/${id}`);
  }

  // --- Scan sign (QR / NFC) of a workplace ---

  // Never from the service worker's cache: after a replacement it would still hold the old sign
  private readonly NO_SW_CACHE = { 'ngsw-bypass': 'true' };

  getSign(id: number): Observable<LocationSign> {
    return this.http.get<LocationSign>(`${this.LOCATIONS_URL}/${id}/sign`, { params: this.NO_SW_CACHE });
  }

  createSign(id: number): Observable<LocationSign> {
    return this.http.post<LocationSign>(`${this.LOCATIONS_URL}/${id}/sign`, {});
  }

  replaceSign(id: number): Observable<LocationSign> {
    return this.http.post<LocationSign>(`${this.LOCATIONS_URL}/${id}/sign/replace`, {});
  }

  getSignQr(id: number): Observable<Blob> {
    return this.http.get(`${this.LOCATIONS_URL}/${id}/sign/qr`, { params: this.NO_SW_CACHE, responseType: 'blob' });
  }

  downloadSignPdf(id: number): Observable<Blob> {
    return this.http.get(`${this.LOCATIONS_URL}/${id}/sign/pdf`, { params: this.NO_SW_CACHE, responseType: 'blob' });
  }
}
