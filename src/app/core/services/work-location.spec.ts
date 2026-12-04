import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { WorkLocationService } from './work-location';

describe('WorkLocationService', () => {
  it('never takes a sign from the service worker cache', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(WorkLocationService);
    const http = TestBed.inject(HttpTestingController);
    service.getSign(5).subscribe();
    service.getSignQr(5).subscribe();
    service.downloadSignPdf(5).subscribe();
    const requests = http.match(() => true);
    expect(requests.map(({ request }) => request.urlWithParams.replace(/^.*work-locations/, ''))).toEqual([
      '/5/sign?ngsw-bypass=true', '/5/sign/qr?ngsw-bypass=true', '/5/sign/pdf?ngsw-bypass=true',
    ]);
  });
});
