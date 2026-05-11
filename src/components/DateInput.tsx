import { useEffect, useRef, useState } from 'react';

interface Props {
  value: string; // "YYYY-MM-DD" or ""
  onChange: (v: string) => void;
  className?: string;
}

/**
 * Three-field date input (YYYY / MM / DD) with auto-advance.
 *
 * - After typing 4 digits in year, focus jumps to month.
 * - After typing 2 digits in month (or 1 digit >= 2), focus jumps to day.
 * - Backspace on an empty field jumps back to the previous one.
 * - Emits an ISO date string (YYYY-MM-DD) or "" when fully cleared.
 *   Partial input is preserved locally but only emitted once each field has
 *   at least one character (padded with leading zeros).
 */
export function DateInput({ value, onChange, className }: Props) {
  const parse = (v: string) => {
    if (!v) return ['', '', ''];
    const parts = v.split('-');
    return [parts[0] ?? '', parts[1] ?? '', parts[2] ?? ''];
  };

  const [year, setYear] = useState(() => parse(value)[0]);
  const [month, setMonth] = useState(() => parse(value)[1]);
  const [day, setDay] = useState(() => parse(value)[2]);

  const yRef = useRef<HTMLInputElement>(null);
  const mRef = useRef<HTMLInputElement>(null);
  const dRef = useRef<HTMLInputElement>(null);
  const lastEmittedRef = useRef(value);

  // Sync from prop when external value changes (e.g., form opened with existing data)
  useEffect(() => {
    if (value !== lastEmittedRef.current) {
      const [y, m, d] = parse(value);
      setYear(y);
      setMonth(m);
      setDay(d);
      lastEmittedRef.current = value;
    }
  }, [value]);

  const emit = (y: string, m: string, d: string) => {
    let result: string;
    if (!y && !m && !d) {
      result = '';
    } else if (y && m && d) {
      result = `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    } else {
      // Partial - emit a best-effort string so parent state is consistent
      result = `${y.padStart(4, '0')}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    lastEmittedRef.current = result;
    onChange(result);
  };

  const onYearChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 4);
    setYear(v);
    emit(v, month, day);
    if (v.length === 4) {
      mRef.current?.focus();
      mRef.current?.select();
    }
  };

  const onMonthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let v = e.target.value.replace(/\D/g, '').slice(0, 2);
    // Clamp single digit to month range hint (don't auto-pad here, just emit clamp on day jump)
    setMonth(v);
    emit(year, v, day);
    // Auto-advance: 2 digits typed, OR 1 digit > 1 (since "2"+ can't be 10/11/12)
    if (v.length === 2 || (v.length === 1 && parseInt(v, 10) >= 2)) {
      dRef.current?.focus();
      dRef.current?.select();
    }
  };

  const onDayChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 2);
    setDay(v);
    emit(year, month, v);
  };

  const onMonthKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && month === '') {
      e.preventDefault();
      yRef.current?.focus();
      const len = year.length;
      setTimeout(() => yRef.current?.setSelectionRange(len, len), 0);
    }
  };

  const onDayKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && day === '') {
      e.preventDefault();
      mRef.current?.focus();
      const len = month.length;
      setTimeout(() => mRef.current?.setSelectionRange(len, len), 0);
    }
  };

  // On blur, pad short month/day to 2 digits for nicer display.
  // We read from e.target.value (DOM) instead of state to avoid a stale-closure
  // race: when typing the 2nd month digit triggers auto-advance to day, this
  // blur handler fires synchronously BEFORE React commits the setMonth("12"),
  // so the closure still sees month === "1" and would incorrectly pad to "01".
  // The DOM, however, already reflects the user's actual input ("12").
  const onMonthBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const v = e.target.value;
    if (v.length === 1) {
      const padded = v.padStart(2, '0');
      setMonth(padded);
      emit(year, padded, day);
    }
  };
  const onDayBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    const v = e.target.value;
    if (v.length === 1) {
      const padded = v.padStart(2, '0');
      setDay(padded);
      emit(year, month, padded);
    }
  };

  const baseInputCls =
    'field-input text-center px-2';

  return (
    <div className={`flex items-center gap-1.5 ${className ?? ''}`}>
      <input
        ref={yRef}
        type="text"
        inputMode="numeric"
        placeholder="YYYY"
        value={year}
        onChange={onYearChange}
        maxLength={4}
        className={baseInputCls}
        style={{ width: '5.5rem', fontFamily: 'JetBrains Mono, monospace' }}
        aria-label="연도"
      />
      <span className="text-moss-700/40 select-none">-</span>
      <input
        ref={mRef}
        type="text"
        inputMode="numeric"
        placeholder="MM"
        value={month}
        onChange={onMonthChange}
        onKeyDown={onMonthKeyDown}
        onBlur={onMonthBlur}
        maxLength={2}
        className={baseInputCls}
        style={{ width: '3.5rem', fontFamily: 'JetBrains Mono, monospace' }}
        aria-label="월"
      />
      <span className="text-moss-700/40 select-none">-</span>
      <input
        ref={dRef}
        type="text"
        inputMode="numeric"
        placeholder="DD"
        value={day}
        onChange={onDayChange}
        onKeyDown={onDayKeyDown}
        onBlur={onDayBlur}
        maxLength={2}
        className={baseInputCls}
        style={{ width: '3.5rem', fontFamily: 'JetBrains Mono, monospace' }}
        aria-label="일"
      />
    </div>
  );
}
