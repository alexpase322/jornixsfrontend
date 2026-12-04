import { TestBed } from '@angular/core/testing';
import { PlatformSession } from './platform-session';

function inMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString().slice(0, 19);
}

describe('PlatformSession', () => {
  function clear(): void {
    sessionStorage.clear();
    localStorage.clear();
  }

  beforeEach(clear);
  afterEach(clear);

  it('lives in this tab only', () => {
    const session = TestBed.inject(PlatformSession);
    session.open({ token: 'opaque', email: 'owner@example.test', expiresAt: inMinutes(480) });
    expect(sessionStorage.getItem('platform_token')).toBe('opaque');
    expect(localStorage.length).toBe(0);
    expect(session.isOpen()).toBeTrue();
    expect(session.email()).toBe('owner@example.test');
  });

  it('survives a reload', () => {
    sessionStorage.setItem('platform_token', 'opaque');
    sessionStorage.setItem('platform_session', JSON.stringify({ email: 'owner@example.test', expiresAt: inMinutes(5) }));
    expect(TestBed.inject(PlatformSession).isOpen()).toBeTrue();
  });

  it('is closed when its time is over, when it is cleared, and without a token', () => {
    const session = TestBed.inject(PlatformSession);
    session.open({ token: 'opaque', email: 'owner@example.test', expiresAt: inMinutes(-1) });
    expect(session.isOpen()).toBeFalse();
    session.open({ token: 'opaque', email: 'owner@example.test', expiresAt: inMinutes(5) });
    sessionStorage.removeItem('platform_token');
    expect(session.isOpen()).toBeFalse();
    session.open({ token: 'opaque', email: 'owner@example.test', expiresAt: inMinutes(5) });
    session.clear();
    expect(session.isOpen()).toBeFalse();
    expect(session.email()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('is closed when what is stored is broken', () => {
    sessionStorage.setItem('platform_token', 'opaque');
    sessionStorage.setItem('platform_session', '{broken');
    expect(TestBed.inject(PlatformSession).isOpen()).toBeFalse();
  });
});
