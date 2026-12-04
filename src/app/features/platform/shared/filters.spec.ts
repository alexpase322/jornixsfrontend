import { dateParam, idParam, isBackwards } from './filters';

describe('filters in the address', () => {
  it('takes a company number, and nothing else', () => {
    expect(idParam('7')).toBe(7);
    for (const value of [null, '', '0', '-1', '1.5', 'x', '7 or 1=1', '1e999', '9007199254740993']) {
      expect(idParam(value)).withContext(`${value}`).toBeNull();
    }
  });

  it('takes a calendar date, and nothing else', () => {
    expect(dateParam('2026-12-03')).toBe('2026-12-03');
    for (const value of [null, '', '2026-13-01', '2026-02-30', '12/03/2026', '2026-12-03T00:00', '2026-12-03&status=x']) {
      expect(dateParam(value)).withContext(`${value}`).toBe('');
    }
  });

  it('a range goes forwards', () => {
    expect(isBackwards('2026-12-03', '2026-12-02')).toBeTrue();
    expect(isBackwards('2026-12-03', '2026-12-03')).toBeFalse();
    expect(isBackwards('2026-12-03', '')).toBeFalse();
    expect(isBackwards('', '2026-12-03')).toBeFalse();
  });
});
