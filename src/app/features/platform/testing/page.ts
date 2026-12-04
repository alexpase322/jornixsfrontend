import { ComponentFixture } from '@angular/core/testing';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { environment } from '../../../../environments/environment';

/** What the tests of the platform panel do with a page. */
export class TestPage {
  constructor(private fixture: ComponentFixture<unknown>, private http: HttpTestingController) {}

  get root(): HTMLElement {
    return this.fixture.nativeElement;
  }

  get text(): string {
    return this.root.textContent!.replace(/\s+/g, ' ');
  }

  get dialog(): HTMLElement | null {
    return this.root.querySelector('[role=dialog]');
  }

  get confirm(): HTMLButtonElement {
    return this.root.querySelector<HTMLButtonElement>('app-confirm-dialog button[type=submit]')!;
  }

  rows(): string[] {
    return this.all('tbody tr').map(row => row.textContent!.replace(/\s+/g, ' ').trim());
  }

  all<T extends HTMLElement>(selector: string): T[] {
    return Array.from(this.root.querySelectorAll<T>(selector));
  }

  labels(): string[] {
    return this.all('button').map(button => button.textContent!.trim());
  }

  click(label: string): void {
    const found = this.all('button, a, label').find(item => item.textContent!.trim() === label);
    if (!found) {
      throw new Error(`Nothing to click says "${label}"`);
    }
    found.click();
    this.fixture.detectChanges();
  }

  type(selector: string, value: string, event = 'input'): void {
    const input = this.root.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event(event));
    this.fixture.detectChanges();
  }

  choose(selector: string, label: string): void {
    const list = this.root.querySelector<HTMLSelectElement>(selector)!;
    const option = Array.from(list.options).find(item => item.text.trim() === label);
    if (!option) {
      throw new Error(`No option "${label}"`);
    }
    list.value = option.value;
    list.dispatchEvent(new Event('change'));
    this.fixture.detectChanges();
  }

  pickDate(selector: string, value: string): void {
    const input = this.root.querySelector<HTMLInputElement & { _flatpickr: { setDate: (date: string, notify: boolean, format: string) => void } }>(selector)!;
    input._flatpickr.setDate(value, true, 'Y-m-d');
    this.fixture.detectChanges();
  }

  /** The one request waiting for an answer. */
  call(method: string, path: string): TestRequest {
    return this.http.expectOne(req => req.method === method && req.url === `${environment.apiUrl}/platform/${path}`);
  }

  none(path: string): void {
    this.http.expectNone(req => req.url === `${environment.apiUrl}/platform/${path}`);
  }

  answer(method: string, path: string, body: object | null): TestRequest {
    const request = this.call(method, path);
    request.flush(body);
    this.fixture.detectChanges();
    return request;
  }

  async refuse(method: string, path: string, message: string, status = 409, code = 'X'): Promise<void> {
    this.call(method, path).flush({ message, code }, { status, statusText: 'x' });
    await this.settle();
  }

  async settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    this.fixture.detectChanges();
  }
}
