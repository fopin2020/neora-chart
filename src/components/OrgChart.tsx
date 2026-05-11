import { useMemo, useState } from 'react';
import type { Member } from '../types';
import { computeLayout, type NodePos, SIZE_R } from '../layout';
import { ContextMenu } from './ContextMenu';

interface Props {
  topId: string;
  mainSecondaryId: string | null;
  childMap: Map<string | null, Member[]>;
  memberMap: Map<string, Member>;
  onSetTop: (id: string) => void;
  onFocus: (id: string) => void;
  onEdit: (m: Member) => void;
  onDelete: (m: Member) => void;
}

interface CtxMenuState {
  x: number;
  y: number;
  member: Member;
}

function fitName(name: string, max: number): string {
  if (name.length <= max) return name;
  return name.slice(0, max - 1) + '…';
}

export function OrgChart({
  topId,
  mainSecondaryId,
  childMap,
  memberMap,
  onSetTop,
  onFocus,
  onEdit,
  onDelete
}: Props) {
  const layout = useMemo(
    () => computeLayout(topId, mainSecondaryId, childMap, memberMap),
    [topId, mainSecondaryId, childMap, memberMap]
  );

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<CtxMenuState | null>(null);

  if (!layout.top) {
    return (
      <div className="w-full h-full flex items-center justify-center text-moss-700/60">
        회원 데이터가 없습니다.
      </div>
    );
  }

  const handleNodeDblClick = (node: NodePos) => {
    // Top itself stays where it is; everyone else gets focused (App decides
    // whether that means changing Main only, or also changing Top).
    if (node.size === 4) return;
    onFocus(node.member.id);
  };

  const handleNodeContextMenu = (node: NodePos, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY, member: node.member });
  };

  const handleTopUplineClick = () => {
    if (layout.top?.member.sponsorId) {
      onSetTop(layout.top.member.sponsorId);
    }
  };

  const handleDrillDown = (node: NodePos) => {
    onSetTop(node.member.id);
  };

  const renderNode = (
    node: NodePos,
    opts: { filled?: boolean } = {}
  ) => {
    const { filled = false } = opts;
    const isHovered = hoveredId === node.member.id;
    const isSmall = node.size === 1 || node.size === 2;
    const showFull =
      node.size === 4 || node.size === 3 || (isHovered && isSmall);
    const displayR =
      isHovered && isSmall ? SIZE_R[3] : node.r;

    // Text content
    let textElems: React.ReactNode = null;
    if (showFull) {
      const m = node.member;
      const maxChars = displayR >= SIZE_R[4] ? 5 : 4;
      const displayName = fitName(m.name, maxChars);
      const nameSize = displayR >= SIZE_R[4] ? 15 : 13;
      const bpSize = displayR >= SIZE_R[4] ? 10 : 9;
      const hasBp = !!m.bpNumber;
      textElems = (
        <>
          <text
            x={node.cx}
            y={hasBp ? node.cy - 6 : node.cy}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={nameSize}
            fontWeight={600}
            fill={filled ? 'white' : 'var(--ink)'}
            style={{ pointerEvents: 'none', fontFamily: 'Pretendard, sans-serif' }}
          >
            {displayName}
          </text>
          {hasBp && (
            <text
              x={node.cx}
              y={node.cy + 10}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={bpSize}
              fill={filled ? 'var(--moss-light)' : 'var(--ink-soft)'}
              style={{ pointerEvents: 'none', fontFamily: 'JetBrains Mono, monospace' }}
            >
              {m.bpNumber}
            </text>
          )}
        </>
      );
    } else {
      const fontSize = node.size === 2 ? 11 : 9;
      const labelChar = node.member.name.slice(0, node.size === 1 ? 1 : 2);
      textElems = (
        <text
          x={node.cx}
          y={node.cy}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight={600}
          fill="var(--ink)"
          style={{ pointerEvents: 'none', fontFamily: 'Pretendard, sans-serif' }}
        >
          {labelChar}
        </text>
      );
    }

    const showInnerRing =
      node.size === 3 || (isHovered && isSmall);

    // Triangle position uses the visible radius (so it stays attached when expanded)
    const triR = displayR;

    return (
      <g
        key={node.member.id}
        onDoubleClick={() => handleNodeDblClick(node)}
        onContextMenu={(e) => handleNodeContextMenu(node, e)}
        onMouseEnter={() => setHoveredId(node.member.id)}
        onMouseLeave={() =>
          setHoveredId((id) => (id === node.member.id ? null : id))
        }
        style={{ cursor: 'pointer' }}
      >
        <circle
          className="circle-shape"
          cx={node.cx}
          cy={node.cy}
          r={displayR}
          fill={filled ? 'var(--moss-deep)' : 'var(--bg)'}
          stroke={filled ? 'var(--moss-deep)' : 'var(--moss)'}
          strokeWidth={node.size === 4 ? 3 : 2.2}
        />
        {showInnerRing && (
          <circle
            cx={node.cx}
            cy={node.cy}
            r={displayR - 6}
            fill="none"
            stroke={filled ? 'var(--moss-light)' : 'var(--moss-deep)'}
            strokeWidth={1.5}
            opacity={0.4}
            style={{ pointerEvents: 'none' }}
          />
        )}
        {textElems}
        {node.hasMoreBelow && (
          <g
            className="triangle-button"
            onClick={(e) => {
              e.stopPropagation();
              handleDrillDown(node);
            }}
          >
            <title>아래 단계로 진입</title>
            <polygon
              points={`${node.cx + triR + 2},${node.cy - 5} ${node.cx + triR + 11},${node.cy} ${node.cx + triR + 2},${node.cy + 5}`}
              fill="var(--moss-deep)"
            />
          </g>
        )}
      </g>
    );
  };

  // Determine hovered node so we can render it last (z-index in SVG = DOM order)
  const allSmallNodes: NodePos[] = [
    ...layout.otherFirsts,
    ...layout.mainPathSecond,
    ...layout.mainPathThird,
    ...layout.otherFirstsSecond
  ];
  const hoveredSmallNode =
    hoveredId !== null
      ? allSmallNodes.find((n) => n.member.id === hoveredId)
      : null;

  return (
    <div className="w-full h-full overflow-auto bg-cream-50 relative">
      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        width="100%"
        style={{ minHeight: layout.height, display: 'block' }}
        preserveAspectRatio="xMinYMin meet"
        onContextMenu={(e) => {
          // Prevent default browser menu on empty SVG areas
          e.preventDefault();
        }}
      >
        {/* Decorative arc behind Top */}
        {layout.top && (
          <path
            className="top-arc"
            d={`M ${layout.top.cx - 30} ${layout.top.cy - layout.top.r - 18}
                Q ${layout.top.cx - layout.top.r - 36} ${layout.top.cy}
                  ${layout.top.cx + 4} ${layout.top.cy + layout.top.r + 24}`}
          />
        )}

        {/* Connections */}
        {layout.connections.map((c, i) => (
          <line
            key={i}
            x1={c.x1}
            y1={c.y1}
            x2={c.x2}
            y2={c.y2}
            stroke={c.faint ? 'var(--moss-light)' : 'var(--ink)'}
            strokeWidth={c.faint ? 1 : 1.4}
            opacity={c.faint ? 0.55 : 0.85}
          />
        ))}

        {/* Top upline triangle (above the Top circle) */}
        {layout.top && layout.topHasUpline && (
          <g
            className="triangle-button"
            onClick={(e) => {
              e.stopPropagation();
              handleTopUplineClick();
            }}
          >
            <title>상위 후원인으로 이동</title>
            {/* Invisible larger hit area to prevent fiddly clicking */}
            <rect
              x={layout.top.cx - 14}
              y={layout.top.cy - layout.top.r - 22}
              width={28}
              height={20}
              fill="transparent"
            />
            <polygon
              points={`${layout.top.cx - 9},${layout.top.cy - layout.top.r - 6}
                       ${layout.top.cx + 9},${layout.top.cy - layout.top.r - 6}
                       ${layout.top.cx},${layout.top.cy - layout.top.r - 18}`}
              fill="var(--moss-deep)"
            />
          </g>
        )}

        {/* Top */}
        {layout.top && renderNode(layout.top, { filled: true })}

        {/* Main 1차 */}
        {layout.mainSecondary && renderNode(layout.mainSecondary)}

        {/* All small nodes EXCEPT hovered */}
        {allSmallNodes
          .filter((n) => n.member.id !== hoveredId)
          .map((n) => renderNode(n))}

        {/* Hovered node last so it renders on top */}
        {hoveredSmallNode && renderNode(hoveredSmallNode)}
      </svg>

      {/* Context menu */}
      {ctxMenu && (
        <ContextMenu
          x={ctxMenu.x}
          y={ctxMenu.y}
          member={ctxMenu.member}
          isAlreadyTop={ctxMenu.member.id === topId}
          onSetTop={() => onSetTop(ctxMenu.member.id)}
          onEdit={() => onEdit(ctxMenu.member)}
          onDelete={() => onDelete(ctxMenu.member)}
          onClose={() => setCtxMenu(null)}
        />
      )}
    </div>
  );
}
