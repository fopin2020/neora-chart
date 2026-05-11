import type { Member } from '../types';

interface Props {
  path: Member[]; // root → ... → current top
  onJump: (id: string) => void;
}

export function Breadcrumb({ path, onJump }: Props) {
  if (path.length === 0) return null;

  return (
    <nav className="flex items-center gap-1.5 text-sm overflow-x-auto py-1">
      <span className="text-[11px] uppercase tracking-widest text-moss-700/60 font-medium mr-2 shrink-0">
        경로
      </span>
      {path.map((m, idx) => {
        const isLast = idx === path.length - 1;
        return (
          <div key={m.id} className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => onJump(m.id)}
              disabled={isLast}
              className={
                'px-2 py-1 rounded text-[13px] transition-colors ' +
                (isLast
                  ? 'text-moss-900 font-semibold cursor-default bg-cream-200/60'
                  : 'text-moss-700 hover:bg-cream-200 hover:text-moss-900 cursor-pointer')
              }
            >
              {m.name}
            </button>
            {!isLast && <span className="text-moss-300">›</span>}
          </div>
        );
      })}
    </nav>
  );
}
