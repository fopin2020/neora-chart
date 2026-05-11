import type { Member } from '../types';
import { countDescendants, maxDepth, getChildren } from '../treeUtils';

interface Props {
  member: Member | null;
  childMap: Map<string | null, Member[]>;
  memberMap: Map<string, Member>;
  variant: 'top' | 'main';
  onEdit?: (m: Member) => void;
  onDelete?: (m: Member) => void;
}

export function InfoPanel({ member, childMap, memberMap, variant, onEdit, onDelete }: Props) {
  if (!member) {
    return (
      <div className="px-5 py-6 text-sm text-moss-700/50 font-light">
        {variant === 'top' ? '상단 회원이 선택되지 않았습니다.' : '1차 메인이 없습니다.'}
      </div>
    );
  }

  const directLegs = getChildren(member.id, childMap).length;
  const depth = maxDepth(member.id, childMap);
  const total = countDescendants(member.id, childMap);
  const sponsor = member.sponsorId ? memberMap.get(member.sponsorId) : null;

  const labelClass = 'text-[11px] uppercase tracking-[0.12em] text-moss-700/60 font-medium';
  const valueClass = 'text-[15px] text-moss-900 font-medium mt-0.5';

  return (
    <div className="px-5 py-5">
      <div className="flex items-baseline justify-between mb-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.18em] text-moss-700/50 font-semibold">
            {variant === 'top' ? 'Top · 크기 4' : 'Main 1차 · 크기 3'}
          </div>
          <h3 className="font-serif text-[26px] leading-tight text-moss-900 mt-1">
            {member.name}
          </h3>
        </div>
        {(onEdit || onDelete) && (
          <div className="flex gap-1">
            {onEdit && (
              <button
                onClick={() => onEdit(member)}
                className="text-[12px] px-2 py-1 rounded text-moss-700 hover:bg-moss-50"
                title="편집"
              >
                편집
              </button>
            )}
            {onDelete && (
              <button
                onClick={() => onDelete(member)}
                className="text-[12px] px-2 py-1 rounded text-[var(--warn)] hover:bg-[rgba(184,106,63,0.08)]"
                title="삭제"
              >
                삭제
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-3">
        <div>
          <div className={labelClass}>BP 번호</div>
          <div className={valueClass} style={{ fontFamily: 'JetBrains Mono, monospace' }}>
            {member.bpNumber || '—'}
          </div>
        </div>
        <div>
          <div className={labelClass}>핸드폰</div>
          <div className={valueClass} style={{ fontFamily: 'JetBrains Mono, monospace' }}>
            {member.phone || '—'}
          </div>
        </div>
        <div>
          <div className={labelClass}>생년월일</div>
          <div className={valueClass} style={{ fontFamily: 'JetBrains Mono, monospace' }}>
            {member.birthDate || '—'}
          </div>
        </div>
        <div>
          <div className={labelClass}>후원인</div>
          <div className={valueClass}>{sponsor ? sponsor.name : '—'}</div>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-cream-200">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="직속 레그" value={directLegs} />
          <Stat label="하위 단계" value={depth} />
          <Stat label="총후견인" value={total} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="text-center">
      <div className="text-[10px] uppercase tracking-[0.12em] text-moss-700/60 font-medium">
        {label}
      </div>
      <div
        className="text-[24px] font-semibold text-moss-800 mt-1 tabular-nums"
        style={{ fontFamily: 'Gowun Batang, serif' }}
      >
        {value}
      </div>
    </div>
  );
}
