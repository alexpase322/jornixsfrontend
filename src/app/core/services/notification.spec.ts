import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NotificationService } from './notification';

describe('NotificationService', () => {
  let service: NotificationService;
  const shown = () => service.notifications().map(item => `${item.type}: ${item.message}`);

  beforeEach(() => service = TestBed.inject(NotificationService));

  it('does not repeat a warning that the page shows again as an error', fakeAsync(() => {
    service.warning('Read only.');
    service.error('Read only.');
    expect(shown()).toEqual(['warning: Read only.']);
    tick(5000);
    expect(shown()).toEqual([]);
  }));

  it('shows a repeated error once, with its full time', fakeAsync(() => {
    service.error('Failed.');
    tick(6000);
    service.error('Failed.');
    expect(shown()).toEqual(['error: Failed.']);
    tick(6000);
    expect(shown()).toEqual(['error: Failed.']);
    tick(1000);
    expect(shown()).toEqual([]);
  }));

  it('keeps a message without end when a page shows the same one with a time', fakeAsync(() => {
    service.error('Suspended.', 0);
    service.error('Suspended.');
    expect(shown()).toEqual(['error: Suspended.']);
    tick(8000);
    expect(shown()).toEqual(['error: Suspended.']);
  }));

  it('a message without end takes the place of the same one with a time', fakeAsync(() => {
    service.error('Suspended.');
    service.error('Suspended.', 0);
    expect(shown()).toEqual(['error: Suspended.']);
    tick(8000);
    expect(shown()).toEqual(['error: Suspended.']);
  }));

  it('keeps different messages and repeated successes as before', fakeAsync(() => {
    service.success('Saved');
    service.success('Saved');
    service.error('One');
    service.error('Two');
    expect(shown()).toEqual(['success: Saved', 'success: Saved', 'error: One', 'error: Two']);
    tick(7000);
    expect(shown()).toEqual([]);
  }));
});
