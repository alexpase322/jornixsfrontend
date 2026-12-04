import { downloadCsv, toCsv } from './csv';

/** The cell of a single value. */
function cell(value: string | number | boolean | null | undefined): string {
  return toCsv([{ value }], [{ header: 'h', value: row => row.value }]).slice('h\r\n'.length, -'\r\n'.length);
}

describe('csv', () => {
  it('writes a header and a line per row', () => {
    const csv = toCsv([{ a: 'Acme', b: 3 }, { a: 'Beta', b: null }], [
      { header: 'Name', value: row => row.a },
      { header: 'Workers', value: row => row.b },
    ]);
    expect(csv).toBe('Name,Workers\r\nAcme,3\r\nBeta,\r\n');
  });

  it('quotes what would break the columns', () => {
    expect(cell('Acme, "the best"')).toBe('"Acme, ""the best"""');
    expect(cell('two\r\nlines')).toBe('"two\r\nlines"');
    expect(cell('a;b')).toBe('"a;b"');
  });

  it('never lets text become a formula', () => {
    for (const text of ['=1+1', '+1 305 555', '-2', '@SUM(A1)', '  =1', '＝1', '＠x', '\t=1', '\r=1', '\n=1']) {
      expect(cell(text).replace(/^"/, '').startsWith(`'`)).withContext(JSON.stringify(text)).toBeTrue();
    }
    expect(cell('=HYPERLINK("http://evil.test","x")')).toBe(`"'=HYPERLINK(""http://evil.test"",""x"")"`);
    expect(cell('a=1')).toBe('a=1');
  });

  it('keeps numbers as numbers', () => {
    expect(cell(-12.5)).toBe('-12.5');
    expect(cell(0)).toBe('0');
    expect(cell(NaN)).toBe('');
    expect(cell(true)).toBe('true');
    expect(cell(undefined)).toBe('');
  });

  it('downloads UTF-8 that Excel recognizes', async () => {
    let saved: Blob | undefined;
    spyOn(window.URL, 'createObjectURL').and.callFake(blob => { saved = blob as Blob; return 'blob:x'; });
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    downloadCsv('companies.csv', [{ name: 'Señal' }], [{ header: 'Name', value: row => row.name }]);
    expect(click).toHaveBeenCalledTimes(1);
    const bytes = new Uint8Array(await saved!.arrayBuffer());
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xEF, 0xBB, 0xBF]);
  });
});
