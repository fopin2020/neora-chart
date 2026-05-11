import { useEffect, useMemo, useRef, useState } from 'react';
import type { Member, MemberInput } from '../types';
import { wouldCreateCycle } from '../treeUtils';

interface Props {
  mode: 'add' | 'edit';
  initial?: Member | null;
  members: Member[];
  memberMap: Map<string, Member>;
  onClose: () => void;
  onSubmit: (input: MemberInput, editingId?: string) => Promise<void>;
}

export function MemberFormModal({ mode, initial, members, memberMap, onClose, onSubmit }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [bpNumber, setBpNumber] = useState(initial?.bpNumber ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? '');
  const [sponsorQuery, setSponsorQuery] = useState(
    initial?.sponsorId ? memberMap.get(initial.sponsorId)?.name ?? '' : ''
  );
  const [sponsorId, setSponsorId] = useState<string | null>(initial?.sponsorId ?? null);
  const [sponsorOpen, setSponsorOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sponsorWrap = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!sponsorWrap.current?.contains(e.target as Node)) setSponsorOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sponsorResults = useMemo(() => {
    const q = sponsorQuery.trim().toLowerCase();
    if (!q) return members.slice(0, 10);
    return members
      .filter((m) => {
        if (mode === 'edit' && initial && m.id === initial.id) return false;
        return (
          m.name.toLowerCase().includes(q) ||
          (m.bpNumber || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [sponsorQuery, members, mode, initial]);

  const submit = async () => {
    setError(null);
    if (!name.trim()) {
      setError('이름은 필수입니다.');
      return;
    }
    if (mode === 'edit' && initial && sponsorId) {
      if (wouldCreateCycle(initial.id, sponsorId, memberMap)) {
        setError('해당 후원인을 지정하면 순환 구조가 만들어집니다.');
        return;
      }
    }
    setSubmitting(true);
    try {
      await onSubmit(
        {
          name: name.trim(),
          bpNumber: bpNumber.trim(),
          phone: phone.trim(),
          birthDate: birthDate.trim(),
          sponsorId
        },
        initial?.id
      );
      onClose();
    } catch (err: any) {
      setError(err?.message ?? '저장 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(36, 48, 36, 0.55)' }}
      onClick={onClose}
    >
      <div
        className="modal-card bg-cream-50 rounded-lg shadow-2xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-3 border-b border-cream-200">
          <div className="text-[10px] uppercase tracking-[0.2em] text-moss-700/60 font-semibold">
            {mode === 'add' ? '회원 추가' : '회원 편집'}
          </div>
          <h2 className="font-serif text-2xl text-moss-900 mt-1">
            {mode === 'add' ? '신규 회원 등록' : (initial?.name || '회원')}
          </h2>
        </div>

        <div className="px-6 py-5 space-y-4">
          <Field label="이름" required>
            <input
              ref={nameRef}
              type="text"
              className="field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="홍길동"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="BP 번호">
              <input
                type="text"
                className="field-input"
                value={bpNumber}
                onChange={(e) => setBpNumber(e.target.value)}
                placeholder="예: 12345678"
                style={{ fontFamily: 'JetBrains Mono, monospace' }}
              />
            </Field>
            <Field label="생년월일">
              <input
                type="date"
                className="field-input"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                style={{ fontFamily: 'JetBrains Mono, monospace' }}
              />
            </Field>
          </div>

          <Field label="핸드폰">
            <input
              type="tel"
              className="field-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="010-0000-0000"
              style={{ fontFamily: 'JetBrains Mono, monospace' }}
            />
          </Field>

          <Field label="후원인">
            <div ref={sponsorWrap} className="relative">
              <input
                type="text"
                className="field-input"
                value={sponsorQuery}
                onChange={(e) => {
                  setSponsorQuery(e.target.value);
                  setSponsorId(null);
                  setSponsorOpen(true);
                }}
                onFocus={() => setSponsorOpen(true)}
                placeholder="이름 또는 BP번호로 검색 (비워두면 최상위)"
              />
              {sponsorId && (
                <button
                  type="button"
                  onClick={() => {
                    setSponsorId(null);
                    setSponsorQuery('');
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-moss-700/60 hover:text-[var(--warn)] px-2"
                >
                  지우기
                </button>
              )}
              {sponsorOpen && sponsorResults.length > 0 && !sponsorId && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-cream-50 border border-cream-200 rounded-md shadow-lg z-10 max-h-60 overflow-auto">
                  {sponsorResults.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setSponsorId(m.id);
                        setSponsorQuery(m.name);
                        setSponsorOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 flex items-center justify-between hover:bg-moss-50"
                    >
                      <span className="font-medium">{m.name}</span>
                      <span
                        className="text-[11px] text-moss-700/60"
                        style={{ fontFamily: 'JetBrains Mono, monospace' }}
                      >
                        {m.bpNumber || '-'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Field>

          {error && (
            <div className="text-sm text-[var(--warn)] bg-[rgba(184,106,63,0.08)] px-3 py-2 rounded">
              {error}
            </div>
          )}
        </div>

        <div className="px-6 py-4 bg-cream-100 border-t border-cream-200 flex justify-end gap-2">
          <button className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            취소
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={submitting}>
            {submitting ? '저장 중…' : mode === 'add' ? '등록' : '저장'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  required,
  children
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="text-[11px] uppercase tracking-[0.12em] text-moss-700/70 font-semibold mb-1.5">
        {label}
        {required && <span className="text-[var(--warn)] ml-1">*</span>}
      </div>
      {children}
    </label>
  );
}
