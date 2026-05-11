import { useEffect, useMemo, useRef, useState } from 'react';
import type { Member } from '../types';

interface Props {
  members: Member[];
  onSelect: (id: string) => void;
}

export function SearchBar({ members, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return members
      .filter((m) => {
        return (
          m.name.toLowerCase().includes(q) ||
          (m.bpNumber || '').toLowerCase().includes(q) ||
          (m.phone || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 10);
  }, [query, members]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const m = results[activeIdx];
      if (m) {
        onSelect(m.id);
        setQuery('');
        setOpen(false);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className="relative w-72">
      <input
        type="text"
        placeholder="이름 / BP번호 / 핸드폰 검색"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="field-input"
      />
      {open && results.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-cream-50 border border-cream-200 rounded-md shadow-lg z-30 fade-in overflow-hidden">
          {results.map((m, i) => (
            <button
              key={m.id}
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => {
                onSelect(m.id);
                setQuery('');
                setOpen(false);
              }}
              className={
                'w-full text-left px-3 py-2 flex items-center justify-between gap-3 transition-colors ' +
                (i === activeIdx ? 'bg-moss-50' : 'hover:bg-cream-100')
              }
            >
              <span className="font-medium text-moss-900">{m.name}</span>
              <span className="text-[11px] text-moss-700/60" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                {m.bpNumber || '-'}
              </span>
            </button>
          ))}
        </div>
      )}
      {open && query.trim() && results.length === 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-cream-50 border border-cream-200 rounded-md shadow-lg z-30 px-3 py-2 text-sm text-moss-700/60">
          검색 결과 없음
        </div>
      )}
    </div>
  );
}
