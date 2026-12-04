import { saveBlob } from './download';

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

// What a spreadsheet takes for a formula, also behind spaces and in full-width characters
const FORMULA = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/;

/** Text typed by customers never becomes a formula. Numbers stay numbers, negative ones too. */
function cell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const text = String(value);
  const safe = FORMULA.test(text) ? `'${text}` : text;
  return /[",;\r\n\t]/.test(safe) || safe !== safe.trim() ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lines = [columns.map(column => cell(column.header)), ...rows.map(row => columns.map(column => cell(column.value(row))))];
  return lines.map(line => line.join(',')).join('\r\n') + '\r\n';
}

/** Downloads the rows. The mark at the start tells Excel that it is UTF-8. */
export function downloadCsv<T>(fileName: string, rows: T[], columns: CsvColumn<T>[]): void {
  saveBlob(new Blob(['﻿', toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' }), fileName);
}
