export interface UserExportBundle {
  exportedAt: string;
  userId: string;
  profile: Record<string, unknown> | null;
  tables: Record<string, Record<string, unknown>[]>;
}

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str =
    typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildUserExportJson(bundle: UserExportBundle): string {
  return JSON.stringify(bundle, null, 2);
}

/**
 * Serializes all exported user tables into a single UTF-8 CSV file with
 * a `section` column so every record can be inspected in Excel or Sheets.
 */
export function buildUserExportCsv(bundle: UserExportBundle): string {
  const rows: Record<string, unknown>[] = [];
  if (bundle.profile) {
    rows.push({ section: 'profile', ...bundle.profile });
  }
  for (const [section, entries] of Object.entries(bundle.tables)) {
    for (const entry of entries) {
      rows.push({ section, ...entry });
    }
  }

  if (rows.length === 0) {
    return 'section,exported_at\nempty,' + escapeCsvCell(bundle.exportedAt) + '\n';
  }

  const headerSet = new Set<string>(['section']);
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      headerSet.add(key);
    }
  }
  const headers = Array.from(headerSet);

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}
