import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Member, MemberInput } from './types';
import {
  buildChildrenMap,
  buildMemberMap,
  generateId,
  getChildren,
  getPathFromRoot
} from './treeUtils';
import {
  bulkSave,
  clearAllMembers,
  deleteMember,
  getAllMembers,
  getMeta,
  saveMember,
  setMeta
} from './db';
import {
  downloadFile,
  exportCSV,
  exportJSON,
  parseCSV,
  parseJSON,
  readFile
} from './portIO';
import { OrgChart } from './components/OrgChart';
import { InfoPanel } from './components/InfoPanel';
import { Breadcrumb } from './components/Breadcrumb';
import { SearchBar } from './components/SearchBar';
import { MemberFormModal } from './components/MemberFormModal';
import { ConfirmDialog } from './components/ConfirmDialog';

type FormState =
  | { mode: 'closed' }
  | { mode: 'add'; presetSponsorId?: string | null }
  | { mode: 'edit'; member: Member };

export default function App() {
  const [members, setMembers] = useState<Member[]>([]);
  const [topId, setTopId] = useState<string | null>(null);
  const [mainSecondaryId, setMainSecondaryId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState<FormState>({ mode: 'closed' });
  const [confirm, setConfirm] = useState<null | {
    title: string;
    message: string;
    onConfirm: () => void;
    danger?: boolean;
  }>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importModeRef = useRef<'json' | 'csv' | 'csv-replace'>('json');

  // ==== Load on mount ====
  useEffect(() => {
    (async () => {
      const all = await getAllMembers();
      setMembers(all);
      const lastTopId = await getMeta<string>('lastTopId');
      const lastMainId = await getMeta<string>('lastMainId');
      if (all.length > 0) {
        const found = lastTopId && all.some((m) => m.id === lastTopId) ? lastTopId : all[0].id;
        setTopId(found);
        if (lastMainId && all.some((m) => m.id === lastMainId && m.sponsorId === found)) {
          setMainSecondaryId(lastMainId);
        }
      }
      setLoaded(true);
    })();
  }, []);

  // ==== Persist last positions ====
  useEffect(() => {
    if (!loaded) return;
    if (topId) setMeta('lastTopId', topId);
    if (mainSecondaryId) setMeta('lastMainId', mainSecondaryId);
  }, [topId, mainSecondaryId, loaded]);

  // ==== Derived maps ====
  const childMap = useMemo(() => buildChildrenMap(members), [members]);
  const memberMap = useMemo(() => buildMemberMap(members), [members]);

  // ==== When top changes, ensure mainSecondaryId is valid ====
  useEffect(() => {
    if (!topId) {
      setMainSecondaryId(null);
      return;
    }
    const firsts = getChildren(topId, childMap);
    if (firsts.length === 0) {
      setMainSecondaryId(null);
      return;
    }
    const stillValid = mainSecondaryId && firsts.some((c) => c.id === mainSecondaryId);
    if (!stillValid) {
      setMainSecondaryId(firsts[0].id);
    }
  }, [topId, childMap]);

  const topMember = topId ? memberMap.get(topId) ?? null : null;
  const mainMember = mainSecondaryId ? memberMap.get(mainSecondaryId) ?? null : null;

  const breadcrumb = useMemo(() => {
    if (!topId) return [];
    return getPathFromRoot(topId, memberMap);
  }, [topId, memberMap]);

  // ==== Actions ====
  const handleSetTop = useCallback((id: string) => {
    setTopId(id);
  }, []);

  // Double-click "focus" semantics:
  //   - Top circle    → no-op (it's already Top)
  //   - Current main  → no-op (already in focus position)
  //   - 1차 OTHER     → become the new main 1차 (Top unchanged)
  //   - Anyone deeper → their parent becomes the new Top, they become main 1차
  //   - No sponsor    → become Top with no main
  const handleFocus = useCallback(
    (memberId: string) => {
      const member = memberMap.get(memberId);
      if (!member) return;
      if (memberId === topId) return;
      if (memberId === mainSecondaryId && member.sponsorId === topId) return;

      if (member.sponsorId === topId) {
        setMainSecondaryId(memberId);
      } else if (member.sponsorId) {
        setTopId(member.sponsorId);
        setMainSecondaryId(memberId);
      } else {
        setTopId(memberId);
        setMainSecondaryId(null);
      }
    },
    [topId, mainSecondaryId, memberMap]
  );

  const submitForm = useCallback(
    async (input: MemberInput, editingId?: string) => {
      if (editingId) {
        const existing = memberMap.get(editingId);
        if (!existing) throw new Error('회원을 찾을 수 없습니다.');
        const updated: Member = {
          ...existing,
          name: input.name,
          bpNumber: input.bpNumber,
          phone: input.phone,
          birthDate: input.birthDate,
          sponsorId: input.sponsorId
        };
        await saveMember(updated);
        setMembers((arr) => arr.map((m) => (m.id === editingId ? updated : m)));
      } else {
        const m: Member = {
          id: generateId(),
          name: input.name,
          bpNumber: input.bpNumber,
          phone: input.phone,
          birthDate: input.birthDate,
          sponsorId: input.sponsorId,
          active: true,
          createdAt: new Date().toISOString()
        };
        await saveMember(m);
        setMembers((arr) => [...arr, m]);
        // If this is the very first member, focus to it
        if (members.length === 0) setTopId(m.id);
      }
    },
    [memberMap, members.length]
  );

  const handleDelete = useCallback(
    async (m: Member) => {
      const childCount = getChildren(m.id, childMap).length;
      const message =
        childCount > 0
          ? `${m.name} 회원에게는 직속 회원 ${childCount}명이 있습니다.\n삭제하면 해당 회원들의 후원인이 빈 값(최상위)이 됩니다.\n계속하시겠습니까?`
          : `${m.name} 회원을 삭제합니다. 되돌릴 수 없습니다.`;
      setConfirm({
        title: '회원 삭제',
        message,
        danger: true,
        onConfirm: async () => {
          // Reassign children's sponsorId to null
          const orphans = getChildren(m.id, childMap).map(
            (c): Member => ({ ...c, sponsorId: null })
          );
          await Promise.all(orphans.map((o) => saveMember(o)));
          await deleteMember(m.id);
          setMembers((arr) =>
            arr
              .filter((x) => x.id !== m.id)
              .map((x) => (x.sponsorId === m.id ? { ...x, sponsorId: null } : x))
          );
          if (topId === m.id) {
            // jump to sponsor or any other root
            const fallback = m.sponsorId ?? null;
            if (fallback) setTopId(fallback);
            else {
              // pick any remaining
              const remaining = members.filter((x) => x.id !== m.id);
              setTopId(remaining[0]?.id ?? null);
            }
          }
          setConfirm(null);
        }
      });
    },
    [childMap, members, topId]
  );

  // ==== Import / Export ====
  const handleExportJSON = () => {
    downloadFile(`neora-members-${todayStamp()}.json`, exportJSON(members), 'application/json');
    setMenuOpen(false);
  };

  const handleExportCSV = () => {
    downloadFile(`neora-members-${todayStamp()}.csv`, exportCSV(members), 'text/csv');
    setMenuOpen(false);
  };

  const triggerImport = (mode: 'json' | 'csv' | 'csv-replace') => {
    importModeRef.current = mode;
    fileInputRef.current?.click();
    setMenuOpen(false);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await readFile(file);
      let imported: Member[];
      if (importModeRef.current === 'json') {
        imported = parseJSON(text);
      } else {
        imported = parseCSV(text);
      }
      if (imported.length === 0) {
        alert('가져올 회원 데이터가 없습니다.');
        return;
      }
      setConfirm({
        title: '가져오기 확인',
        message: `${imported.length}명의 회원을 가져옵니다.\n${
          importModeRef.current === 'csv-replace'
            ? '⚠ 기존 데이터를 모두 지우고 교체합니다.'
            : '기존 데이터에 병합합니다 (같은 ID는 덮어씀).'
        }\n계속하시겠습니까?`,
        danger: importModeRef.current === 'csv-replace',
        onConfirm: async () => {
          if (importModeRef.current === 'csv-replace') {
            await clearAllMembers();
            setMembers([]);
          }
          await bulkSave(imported);
          const all = await getAllMembers();
          setMembers(all);
          if (all.length > 0 && (!topId || !all.some((x) => x.id === topId))) {
            // Pick a root (no sponsor) as the first top
            const root = all.find((m) => !m.sponsorId) ?? all[0];
            setTopId(root.id);
          }
          setConfirm(null);
        }
      });
    } catch (err: any) {
      alert('가져오기 실패: ' + (err?.message ?? '알 수 없는 오류'));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (!loaded) {
    return (
      <div className="h-full flex items-center justify-center text-moss-700/60">
        <div className="text-center">
          <div className="font-serif text-2xl text-moss-800">NEORA</div>
          <div className="text-sm mt-2">불러오는 중…</div>
        </div>
      </div>
    );
  }

  const hasMembers = members.length > 0;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="border-b border-cream-200 bg-cream-50 px-6 py-3 flex items-center gap-4 shrink-0">
        <div className="flex items-baseline gap-2 mr-2">
          <div
            className="font-serif text-2xl tracking-wide text-moss-900"
            style={{ fontFamily: 'Gowun Batang, serif' }}
          >
            NEORA
          </div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-moss-700/60">
            회원 관계도
          </div>
        </div>

        <div className="flex-1">
          {hasMembers && <Breadcrumb path={breadcrumb} onJump={handleSetTop} />}
        </div>

        <SearchBar members={members} onSelect={handleSetTop} />

        <button
          className="btn btn-secondary"
          onClick={() => {
            // jump to root of current chain
            if (breadcrumb.length > 0) handleSetTop(breadcrumb[0].id);
          }}
          title="현재 라인의 최상위로"
          disabled={breadcrumb.length <= 1}
        >
          맨 위로
        </button>

        <button className="btn btn-primary" onClick={() => setForm({ mode: 'add' })}>
          + 신규
        </button>

        <div className="relative">
          <button
            className="btn btn-secondary"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="더보기"
          >
            ⋯
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute top-full right-0 mt-1 bg-cream-50 border border-cream-200 rounded-md shadow-lg z-20 w-48 fade-in py-1">
                <MenuItem onClick={handleExportJSON}>JSON 내보내기</MenuItem>
                <MenuItem onClick={handleExportCSV}>CSV 내보내기</MenuItem>
                <div className="border-t border-cream-200 my-1" />
                <MenuItem onClick={() => triggerImport('json')}>JSON 가져오기 (병합)</MenuItem>
                <MenuItem onClick={() => triggerImport('csv')}>CSV 가져오기 (병합)</MenuItem>
                <MenuItem onClick={() => triggerImport('csv-replace')} danger>
                  CSV로 전체 교체
                </MenuItem>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Main content */}
      <div className="flex-1 flex min-h-0">
        {/* Left: chart */}
        <main className="flex-1 min-w-0 relative">
          {hasMembers && topId ? (
            <OrgChart
              topId={topId}
              mainSecondaryId={mainSecondaryId}
              childMap={childMap}
              memberMap={memberMap}
              onSetTop={handleSetTop}
              onFocus={handleFocus}
              onEdit={(m) => setForm({ mode: 'edit', member: m })}
              onDelete={handleDelete}
            />
          ) : (
            <EmptyState onAdd={() => setForm({ mode: 'add' })} />
          )}
        </main>

        {/* Right: info panels */}
        <aside className="w-[340px] border-l border-cream-200 bg-cream-100/40 flex flex-col shrink-0">
          <div className="flex-1 min-h-0 overflow-auto">
            <InfoPanel
              member={topMember}
              childMap={childMap}
              memberMap={memberMap}
              variant="top"
              onEdit={(m) => setForm({ mode: 'edit', member: m })}
              onDelete={handleDelete}
            />
            <div className="border-t border-cream-200" />
            <InfoPanel
              member={mainMember}
              childMap={childMap}
              memberMap={memberMap}
              variant="main"
              onEdit={(m) => setForm({ mode: 'edit', member: m })}
              onDelete={handleDelete}
            />
          </div>
          <div className="px-5 py-3 border-t border-cream-200 text-[11px] text-moss-700/60 leading-relaxed">
            <div className="font-medium mb-1 text-moss-700/80">사용법</div>
            <div>· 작은 원에 마우스 올리면 이름·BP 미리보기</div>
            <div>· 더블클릭 → 그 회원이 포커스(1차 메인) 자리로</div>
            <div>· 우클릭 → 「여기서부터 보기」로 Top 이동</div>
            <div>· 작은 원 옆 ▶ 아래 단계로 진입</div>
            <div>· Top 위 ▲ 후원인으로 이동</div>
          </div>
        </aside>
      </div>

      {/* Modals */}
      {form.mode !== 'closed' && (
        <MemberFormModal
          mode={form.mode}
          initial={form.mode === 'edit' ? form.member : null}
          members={members}
          memberMap={memberMap}
          onClose={() => setForm({ mode: 'closed' })}
          onSubmit={submitForm}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          danger={confirm.danger}
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}

      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept={importModeRef.current === 'json' ? '.json,application/json' : '.csv,text/csv'}
        className="hidden"
        onChange={handleFileSelected}
      />
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  danger
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={
        'w-full text-left px-3 py-2 text-sm transition-colors ' +
        (danger ? 'text-[var(--warn)] hover:bg-[rgba(184,106,63,0.08)]' : 'text-moss-800 hover:bg-cream-100')
      }
    >
      {children}
    </button>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="h-full flex items-center justify-center">
      <div className="text-center max-w-sm">
        <div className="font-serif text-3xl text-moss-900 mb-3">시작하기</div>
        <p className="text-sm text-moss-700 leading-relaxed mb-5">
          첫 회원을 등록해 조직도를 시작하세요.
          <br />
          이후 추가하는 회원의 「후원인」을 지정하면 자동으로 트리가 만들어집니다.
        </p>
        <button className="btn btn-primary" onClick={onAdd}>
          + 첫 회원 등록
        </button>
        <p className="text-[11px] text-moss-700/60 mt-4 leading-relaxed">
          기존 데이터가 있으시면 우측 상단 ⋯ 메뉴에서
          <br />
          CSV / JSON으로 일괄 가져올 수 있습니다.
        </p>
      </div>
    </div>
  );
}

function todayStamp() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}
