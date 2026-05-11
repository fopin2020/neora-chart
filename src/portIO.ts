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
  const rawHeaders = parseCSVLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map(parseCSVLine);

  // Map Korean/English header variants to canonical names
  const headerMap: Record<string, string> = {
    id: 'id',
    name: 'name',
    이름: 'name',
    성명: 'name',
    bpnumber: 'bpNumber',
    bp번호: 'bpNumber',
    bp: 'bpNumber',
    phone: 'phone',
    핸드폰: 'phone',
    휴대폰: 'phone',
    연락처: 'phone',
    전화번호: 'phone',
    birthdate: 'birthDate',
    생년월일: 'birthDate',
    생일: 'birthDate',
    sponsorbpnumber: 'sponsorBpNumber',
    후원인bp: 'sponsorBpNumber',
    후원인bp번호: 'sponsorBpNumber',
    sponsorname: 'sponsorName',
    후원인: 'sponsorName',
    후원인이름: 'sponsorName',
    sponsorid: 'sponsorId',
    active: 'active',
    활성: 'active'
  };

  const headers = rawHeaders.map((h) => {
    const key = h.toLowerCase().replace(/\s+/g, '');
    return headerMap[key] ?? h;
  });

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
    throw new Error('CSV에 이름(name) 컬럼이 필요합니다.');
  }

  // Pass 1: create members with original BP numbers retained
  const tmp: (Member & { _sponsorBp?: string; _sponsorName?: string })[] = [];
  for (const row of rows) {
    const rawBirth = birthIdx >= 0 ? (row[birthIdx]?.trim() ?? '') : '';
    const m: Member & { _sponsorBp?: string; _sponsorName?: string } = {
      id: (idIdx >= 0 && row[idIdx]?.trim()) || generateId(),
      name: row[nameIdx]?.trim() ?? '',
      bpNumber: bpIdx >= 0 ? row[bpIdx]?.trim() ?? '' : '',
      phone: phoneIdx >= 0 ? row[phoneIdx]?.trim() ?? '' : '',
      birthDate: normalizeBirthDate(rawBirth),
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

/**
 * Excel often serializes dates as M/D/YYYY, MM/DD/YYYY, or YYYY.MM.DD.
 * Normalize whatever we get into YYYY-MM-DD.
 */
function normalizeBirthDate(s: string): string {
  if (!s) return '';
  const trimmed = s.trim();
  // Already ISO?
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // YYYY.MM.DD or YYYY/MM/DD
  let m = trimmed.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  // M/D/YYYY (US-style, common Excel default)
  m = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  // D-MMM-YY or similar — give up and return original
  return trimmed;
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
