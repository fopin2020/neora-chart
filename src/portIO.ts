import type { Member } from './types';
import { generateId } from './treeUtils';

// ============================================================
// JSON
// ============================================================
export function exportJSON(members: Member[]): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), members }, null, 2);
}

export function parseJSON(text: string): Member[] {
  const data = JSON.parse(text);
  if (!data.members || !Array.isArray(data.members)) {
    throw new Error('JSON 형식이 올바르지 않습니다 (members 배열 없음)');
  }
  return data.members.map(normalizeMember);
}

// ============================================================
// CSV
// ============================================================
const CSV_HEADERS = [
  'id',
  'name',
  'bpNumber',
  'phone',
  'birthDate',
  'sponsorBpNumber',
  'sponsorName',
  'active'
];

function csvEscape(s: string): string {
  if (s == null) return '';
  const str = String(s);
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

export function exportCSV(members: Member[]): string {
  const map = new Map(members.map((m) => [m.id, m]));
  const lines = [CSV_HEADERS.join(',')];
  for (const m of members) {
    const sponsor = m.sponsorId ? map.get(m.sponsorId) : null;
    const row = [
      m.id,
      m.name,
      m.bpNumber,
      m.phone,
      m.birthDate,
      sponsor?.bpNumber ?? '',
      sponsor?.name ?? '',
      m.active ? '1' : '0'
    ];
    lines.push(row.map(csvEscape).join(','));
  }
  return '\uFEFF' + lines.join('\n'); // BOM for Excel Korean compatibility
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === ',') {
        result.push(cur);
        cur = '';
      } else if (ch === '"') {
        inQuotes = true;
      } else {
        cur += ch;
      }
    }
  }
  result.push(cur);
  return result;
}

export function parseCSV(text: string): Member[] {
  // strip BOM
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const headers = parseCSVLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map(parseCSVLine);

  const idIdx = headers.indexOf('id');
  const nameIdx = headers.indexOf('name');
  const bpIdx = headers.indexOf('bpNumber');
  const phoneIdx = headers.indexOf('phone');
  const birthIdx = headers.indexOf('birthDate');
  const sponsorBpIdx = headers.indexOf('sponsorBpNumber');
  const sponsorNameIdx = headers.indexOf('sponsorName');
  const sponsorIdIdx = headers.indexOf('sponsorId');
  const activeIdx = headers.indexOf('active');

  if (nameIdx === -1) {
    throw new Error('CSV에 name 컬럼이 필요합니다.');
  }

  // Pass 1: create members with original BP numbers retained
  const tmp: (Member & { _sponsorBp?: string; _sponsorName?: string })[] = [];
  for (const row of rows) {
    const m: Member & { _sponsorBp?: string; _sponsorName?: string } = {
      id: (idIdx >= 0 && row[idIdx]?.trim()) || generateId(),
      name: row[nameIdx]?.trim() ?? '',
      bpNumber: bpIdx >= 0 ? row[bpIdx]?.trim() ?? '' : '',
      phone: phoneIdx >= 0 ? row[phoneIdx]?.trim() ?? '' : '',
      birthDate: birthIdx >= 0 ? row[birthIdx]?.trim() ?? '' : '',
      sponsorId: sponsorIdIdx >= 0 ? row[sponsorIdIdx]?.trim() || null : null,
      active: activeIdx >= 0 ? row[activeIdx]?.trim() !== '0' : true,
      createdAt: new Date().toISOString(),
      _sponsorBp: sponsorBpIdx >= 0 ? row[sponsorBpIdx]?.trim() || undefined : undefined,
      _sponsorName: sponsorNameIdx >= 0 ? row[sponsorNameIdx]?.trim() || undefined : undefined
    };
    if (!m.name) continue;
    tmp.push(m);
  }

  // Pass 2: resolve sponsorId by BP number, then by name
  const byBp = new Map<string, string>(); // bpNumber → id
  const byName = new Map<string, string>();
  for (const m of tmp) {
    if (m.bpNumber) byBp.set(m.bpNumber, m.id);
    byName.set(m.name, m.id);
  }
  for (const m of tmp) {
    if (!m.sponsorId) {
      if (m._sponsorBp && byBp.has(m._sponsorBp)) m.sponsorId = byBp.get(m._sponsorBp)!;
      else if (m._sponsorName && byName.has(m._sponsorName)) m.sponsorId = byName.get(m._sponsorName)!;
    }
    delete m._sponsorBp;
    delete m._sponsorName;
  }

  return tmp.map(({ _sponsorBp, _sponsorName, ...rest }: any) => rest as Member);
}

function normalizeMember(raw: any): Member {
  return {
    id: raw.id ?? generateId(),
    name: raw.name ?? '',
    bpNumber: raw.bpNumber ?? '',
    phone: raw.phone ?? '',
    birthDate: raw.birthDate ?? '',
    sponsorId: raw.sponsorId ?? null,
    active: raw.active === undefined ? true : !!raw.active,
    createdAt: raw.createdAt ?? new Date().toISOString()
  };
}

// ============================================================
// File download/upload helpers
// ============================================================
export function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 200);
}

export function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, 'utf-8');
  });
}
