import { useEffect, useRef } from 'react';
import type { Member } from '../types';

interface Props {
  x: number;
  y: number;
  member: Member;
  isAlreadyTop: boolean;
  onSetTop: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function ContextMenu({
  x,
  y,
  member,
  isAlreadyTop,
  onSetTop,
  onEdit,
  onDelete,
  onClose
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Delay handler attachment so the opening right-click doesn't immediately close it
    const t = setTimeout(() => {
      const onClick = (e: MouseEvent) => {
        if (!ref.current?.contains(e.target as Node)) onClose();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
      };
      const onContext = (e: MouseEvent) => {
        if (!ref.current?.contains(e.target as Node)) onClose();
      };
      document.addEventListener('mousedown', onClick);
      document.addEventListener('keydown', onKey);
      document.addEventListener('contextmenu', onContext);
      (ref.current as any).__cleanup = () => {
        document.removeEventListener('mousedown', onClick);
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('contextmenu', onContext);
      };
    }, 0);
    return () => {
      clearTimeout(t);
      const cleanup = (ref.current as any)?.__cleanup;
      if (cleanup) cleanup();
    };
  }, [onClose]);

  // Clamp to viewport so menu doesn't go off-screen
  const menuWidth = 180;
  const menuHeight = 130;
  const adjustedX = Math.min(x, window.innerWidth - menuWidth - 8);
  const adjustedY = Math.min(y, window.innerHeight - menuHeight - 8);

  return (
    <div
      ref={ref}
      className="fixed z-50 bg-cream-50 border border-cream-200 rounded-md shadow-xl fade-in py-1"
      style={{ left: adjustedX, top: adjustedY, width: menuWidth }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-3 py-2 border-b border-cream-200">
        <div className="text-[10px] uppercase tracking-[0.15em] text-moss-700/60 font-semibold">
          회원
        </div>
        <div className="text-sm font-semibold text-moss-900 mt-0.5 truncate">
          {member.name}
        </div>
      </div>
      <MenuItem
        onClick={() => {
          onSetTop();
          onClose();
        }}
        disabled={isAlreadyTop}
        primary
      >
        여기서부터 보기
      </MenuItem>
      <div className="border-t border-cream-200 my-1" />
      <MenuItem
        onClick={() => {
          onEdit();
          onClose();
        }}
      >
        편집
      </MenuItem>
      <MenuItem
        onClick={() => {
          onDelete();
          onClose();
        }}
        danger
      >
        삭제
      </MenuItem>
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  disabled,
  primary,
  danger
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={
        'w-full text-left px-3 py-2 text-sm transition-colors ' +
        (disabled
          ? 'text-moss-700/30 cursor-not-allowed'
          : danger
            ? 'text-[var(--warn)] hover:bg-[rgba(184,106,63,0.08)]'
            : primary
              ? 'text-moss-900 font-medium hover:bg-moss-50'
              : 'text-moss-800 hover:bg-cream-100')
      }
    >
      {children}
    </button>
  );
}
