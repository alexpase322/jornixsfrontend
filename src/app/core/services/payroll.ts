import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Form940,
  Form941,
  LunchPolicy,
  LunchSettings,
  Nec1099PdfRequest,
  Nec1099Report,
  PayAdjustment,
  PayrollRun,
  PayrollRunRequest,
  PayrollSettings,
  PayStub,
  W2Report,
  W4Data,
} from '../models/payroll.models';

/** W-2 payroll: settings, payroll runs, pay stubs, Form W-4 and the federal tax forms. */
@Injectable({
  providedIn: 'root'
})
export class PayrollService {
  private readonly ADMIN_URL = `${environment.apiUrl}/admin`;
  private readonly WORKER_URL = `${environment.apiUrl}/worker/payroll`;

  constructor(private http: HttpClient) {}

  // --- Lunch rule ---

  getLunchSettings(): Observable<LunchSettings> {
    return this.http.get<LunchSettings>(`${this.ADMIN_URL}/lunch-policy`);
  }

  /** Adds a rule from its start date on; a rule already starting that day is replaced. */
  setLunchPolicy(policy: LunchPolicy): Observable<LunchSettings> {
    return this.http.post<LunchSettings>(`${this.ADMIN_URL}/lunch-policy`, policy);
  }

  /** The rule in force today for the signed-in worker's company; null when there is none. */
  getOwnLunchPolicy(): Observable<LunchPolicy | null> {
    return this.http.get<LunchPolicy | null>(`${environment.apiUrl}/worker/lunch-policy`);
  }

  // --- Other income and deductions for 1099 contractors ---

  listAdjustments(startDate: string, endDate: string, workerId?: number | null): Observable<PayAdjustment[]> {
    let params = new HttpParams().set('startDate', startDate).set('endDate', endDate);
    if (workerId) {
      params = params.set('workerId', workerId);
    }
    return this.http.get<PayAdjustment[]>(`${this.ADMIN_URL}/pay-adjustments`, { params });
  }

  createAdjustment(adjustment: PayAdjustment): Observable<PayAdjustment> {
    return this.http.post<PayAdjustment>(`${this.ADMIN_URL}/pay-adjustments`, adjustment);
  }

  deleteAdjustment(id: number): Observable<void> {
    return this.http.delete<void>(`${this.ADMIN_URL}/pay-adjustments/${id}`);
  }

  // --- Form 1099-NEC ---

  nec1099Report(year: number): Observable<Nec1099Report> {
    const params = new HttpParams().set('year', year);
    return this.http.get<Nec1099Report>(`${this.ADMIN_URL}/year-end/1099-nec`, { params });
  }

  /** Copy B and Copy 2 for the recipient, with the amounts confirmed on screen. Nothing is saved. */
  downloadNec1099(request: Nec1099PdfRequest): Observable<Blob> {
    return this.http.post(`${this.ADMIN_URL}/year-end/1099-nec/pdf`, request, { responseType: 'blob' });
  }

  // --- Administrator: settings ---

  getSettings(): Observable<PayrollSettings> {
    return this.http.get<PayrollSettings>(`${this.ADMIN_URL}/payroll/settings`);
  }

  updateSettings(settings: PayrollSettings): Observable<PayrollSettings> {
    return this.http.put<PayrollSettings>(`${this.ADMIN_URL}/payroll/settings`, settings);
  }

  // --- Administrator: payroll runs ---

  previewRun(request: PayrollRunRequest): Observable<PayrollRun> {
    return this.http.post<PayrollRun>(`${this.ADMIN_URL}/payroll/runs/preview`, request);
  }

  finalizeRun(request: PayrollRunRequest): Observable<PayrollRun> {
    return this.http.post<PayrollRun>(`${this.ADMIN_URL}/payroll/runs`, request);
  }

  listRuns(): Observable<PayrollRun[]> {
    return this.http.get<PayrollRun[]>(`${this.ADMIN_URL}/payroll/runs`);
  }

  getRun(runId: number): Observable<PayrollRun> {
    return this.http.get<PayrollRun>(`${this.ADMIN_URL}/payroll/runs/${runId}`);
  }

  deleteRun(runId: number): Observable<void> {
    return this.http.delete<void>(`${this.ADMIN_URL}/payroll/runs/${runId}`);
  }

  downloadRunPayStubs(runId: number): Observable<Blob> {
    return this.http.get(`${this.ADMIN_URL}/payroll/runs/${runId}/paystubs/pdf`, { responseType: 'blob' });
  }

  downloadPayStub(stubId: number): Observable<Blob> {
    return this.http.get(`${this.ADMIN_URL}/payroll/paystubs/${stubId}/pdf`, { responseType: 'blob' });
  }

  // --- Administrator: tax forms ---

  getForm941(year: number, quarter: number, deposits: number | null): Observable<Form941> {
    return this.http.get<Form941>(`${this.ADMIN_URL}/payroll/forms/941`, { params: this.formParams(year, deposits, quarter) });
  }

  downloadForm941(year: number, quarter: number, deposits: number | null): Observable<Blob> {
    return this.http.get(`${this.ADMIN_URL}/payroll/forms/941/pdf`, {
      params: this.formParams(year, deposits, quarter),
      responseType: 'blob'
    });
  }

  getForm940(year: number, deposits: number | null): Observable<Form940> {
    return this.http.get<Form940>(`${this.ADMIN_URL}/payroll/forms/940`, { params: this.formParams(year, deposits) });
  }

  downloadForm940(year: number, deposits: number | null): Observable<Blob> {
    return this.http.get(`${this.ADMIN_URL}/payroll/forms/940/pdf`, {
      params: this.formParams(year, deposits),
      responseType: 'blob'
    });
  }

  getW2Report(year: number): Observable<W2Report> {
    return this.http.get<W2Report>(`${this.ADMIN_URL}/payroll/forms/w2`, { params: this.formParams(year, null) });
  }

  /** Copies B, C and D of Form W-2 for one employee, or for everyone when workerId is null. */
  downloadW2(year: number, workerId: number | null): Observable<Blob> {
    let params = this.formParams(year, null);
    if (workerId !== null) {
      params = params.set('workerId', workerId);
    }
    return this.http.get(`${this.ADMIN_URL}/payroll/forms/w2/pdf`, { params, responseType: 'blob' });
  }

  downloadW3Totals(year: number): Observable<Blob> {
    return this.http.get(`${this.ADMIN_URL}/payroll/forms/w3/pdf`, {
      params: this.formParams(year, null),
      responseType: 'blob'
    });
  }

  // --- Administrator: an employee's Form W-4 ---

  /** Emits null when the employee has not completed a W-4 yet. */
  getWorkerW4(workerId: number): Observable<W4Data | null> {
    return this.http.get<W4Data | null>(`${this.ADMIN_URL}/workers/${workerId}/w4`);
  }

  updateWorkerW4(workerId: number, w4: W4Data): Observable<W4Data> {
    return this.http.put<W4Data>(`${this.ADMIN_URL}/workers/${workerId}/w4`, w4);
  }

  downloadWorkerW4(workerId: number): Observable<Blob> {
    return this.http.get(`${this.ADMIN_URL}/workers/${workerId}/w4/pdf`, { responseType: 'blob' });
  }

  // --- Employee: own pay stubs and W-4 ---

  getMyPayStubs(): Observable<PayStub[]> {
    return this.http.get<PayStub[]>(`${this.WORKER_URL}/paystubs`);
  }

  downloadMyPayStub(stubId: number): Observable<Blob> {
    return this.http.get(`${this.WORKER_URL}/paystubs/${stubId}/pdf`, { responseType: 'blob' });
  }

  /** Emits null when no W-4 is on file. */
  getMyW4(): Observable<W4Data | null> {
    return this.http.get<W4Data | null>(`${this.WORKER_URL}/w4`);
  }

  updateMyW4(w4: W4Data): Observable<W4Data> {
    return this.http.put<W4Data>(`${this.WORKER_URL}/w4`, w4);
  }

  downloadMyW4(): Observable<Blob> {
    return this.http.get(`${this.WORKER_URL}/w4/pdf`, { responseType: 'blob' });
  }

  private formParams(year: number, deposits: number | null, quarter?: number): HttpParams {
    let params = new HttpParams().set('year', year);
    if (quarter !== undefined) {
      params = params.set('quarter', quarter);
    }
    if (deposits !== null && deposits !== undefined && !Number.isNaN(deposits)) {
      params = params.set('deposits', deposits);
    }
    return params;
  }
}
