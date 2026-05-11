import type { Member } from './types';
import { getChildren } from './treeUtils';

export interface NodePos {
  member: Member;
  cx: number;
  cy: number;
  r: number;
  size: 1 | 2 | 3 | 4;
  hasMoreBelow: boolean;
  isMainSecondary?: boolean;
  isOtherFirst?: boolean;
}

export interface ChartLayout {
  top: NodePos | null;
  topHasUpline: boolean;
  mainSecondary: NodePos | null;
  otherFirsts: NodePos[];
  mainPathSecond: NodePos[];
  mainPathThird: NodePos[];
  otherFirstsSecond: NodePos[];
  connections: Connection[];
  width: number;
  height: number;
}

export interface Connection {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  faint?: boolean;
}

export const SIZE_R = { 1: 16, 2: 26, 3: 42, 4: 58 } as const;

const COL = {
  TOP: 130,
  MAIN: 380,
  SECOND: 640,
  THIRD: 850
};

const TOP_CY = 200;
const MIN_Y = 80;

export function computeLayout(
  topId: string,
  mainSecondaryId: string | null,
  childMap: Map<string | null, Member[]>,
  memberMap: Map<string, Member>
): ChartLayout {
  const top = memberMap.get(topId);
  if (!top) {
    return {
      top: null,
      topHasUpline: false,
      mainSecondary: null,
      otherFirsts: [],
      mainPathSecond: [],
      mainPathThird: [],
      otherFirstsSecond: [],
      connections: [],
      width: 1200,
      height: 600
    };
  }

  const topHasUpline = !!top.sponsorId && memberMap.has(top.sponsorId);
  const allFirsts = getChildren(topId, childMap);

  let main: Member | null = null;
  if (mainSecondaryId) {
    const m = allFirsts.find((c) => c.id === mainSecondaryId);
    if (m) main = m;
  }
  if (!main && allFirsts.length > 0) main = allFirsts[0];

  const others = main ? allFirsts.filter((c) => c.id !== main!.id) : allFirsts;
  const mainSecond = main ? getChildren(main.id, childMap) : [];

  // Top
  const topNode: NodePos = {
    member: top,
    cx: COL.TOP,
    cy: TOP_CY,
    r: SIZE_R[4],
    size: 4,
    hasMoreBelow: false
  };

  // Main 1차
  let mainNode: NodePos | null = null;
  if (main) {
    mainNode = {
      member: main,
      cx: COL.MAIN,
      cy: TOP_CY,
      r: SIZE_R[3],
      size: 3,
      hasMoreBelow: false,
      isMainSecondary: true
    };
  }

  // Main 2nd: fan around TOP_CY but clamp to MIN_Y
  const mainSecondCount = mainSecond.length;
  const mainSecondGap = 80;
  const mainSecondTotalH = Math.max(0, (mainSecondCount - 1) * mainSecondGap);
  const idealStartY = TOP_CY - mainSecondTotalH / 2;
  const actualStartY = Math.max(MIN_Y, idealStartY);

  const mainSecondNodes: NodePos[] = mainSecond.map((m, i) => ({
    member: m,
    cx: COL.SECOND,
    cy: mainSecondCount === 1 ? TOP_CY : actualStartY + i * mainSecondGap,
    r: SIZE_R[2],
    size: 2,
    hasMoreBelow: false
  }));

  // 3rd level: children of each 2차 main
  const thirdNodes: NodePos[] = [];
  const thirdConnections: Connection[] = [];
  let maxThirdY = 0;

  for (const parent of mainSecondNodes) {
    const children = getChildren(parent.member.id, childMap);
    if (children.length === 0) continue;
    const gap = 30;
    const startY = parent.cy - ((children.length - 1) * gap) / 2;
    children.forEach((c, idx) => {
      const grandChildren = getChildren(c.id, childMap);
      const node: NodePos = {
        member: c,
        cx: COL.THIRD + (idx % 2 === 0 ? 0 : 14),
        cy: startY + idx * gap,
        r: SIZE_R[1],
        size: 1,
        hasMoreBelow: grandChildren.length > 0
      };
      thirdNodes.push(node);
      thirdConnections.push({
        x1: parent.cx + parent.r * 0.85,
        y1: parent.cy,
        x2: node.cx - node.r,
        y2: node.cy
      });
      if (node.cy > maxThirdY) maxThirdY = node.cy;
    });
  }

  // Other firsts cascade below Top
  const otherFirstStartY = TOP_CY + SIZE_R[4] + 40;
  const otherFirstGap = 72;

  const otherFirstNodes: NodePos[] = [];
  const otherFirstsSecondNodes: NodePos[] = [];
  const otherFirstsConnections: Connection[] = [];

  others.forEach((m, i) => {
    const cy = otherFirstStartY + i * otherFirstGap;
    const cx = COL.TOP + (i * 10);
    const node: NodePos = {
      member: m,
      cx,
      cy,
      r: SIZE_R[2],
      size: 2,
      hasMoreBelow: false,
      isOtherFirst: true
    };
    otherFirstNodes.push(node);

    const children = getChildren(m.id, childMap);
    children.slice(0, 8).forEach((c, j) => {
      const grandChildren = getChildren(c.id, childMap);
      const childNode: NodePos = {
        member: c,
        cx: cx + node.r + 24 + (j * 24),
        cy: cy + (j % 2 === 0 ? -8 : 8),
        r: SIZE_R[1],
        size: 1,
        hasMoreBelow: grandChildren.length > 0
      };
      otherFirstsSecondNodes.push(childNode);
      otherFirstsConnections.push({
        x1: node.cx + node.r * 0.75,
        y1: node.cy,
        x2: childNode.cx - childNode.r,
        y2: childNode.cy,
        faint: true
      });
    });
  });

  // Connections
  const connections: Connection[] = [];
  if (mainNode) {
    connections.push({
      x1: topNode.cx + topNode.r,
      y1: topNode.cy,
      x2: mainNode.cx - mainNode.r,
      y2: mainNode.cy
    });
  }
  for (const o of otherFirstNodes) {
    connections.push({
      x1: topNode.cx + topNode.r * 0.3,
      y1: topNode.cy + topNode.r * 0.9,
      x2: o.cx,
      y2: o.cy - o.r
    });
  }
  if (mainNode) {
    for (const s of mainSecondNodes) {
      connections.push({
        x1: mainNode.cx + mainNode.r,
        y1: mainNode.cy,
        x2: s.cx - s.r,
        y2: s.cy
      });
    }
  }
  connections.push(...thirdConnections);
  connections.push(...otherFirstsConnections);

  // Height
  const lastMainSecondY =
    mainSecondNodes.length > 0
      ? mainSecondNodes[mainSecondNodes.length - 1].cy
      : TOP_CY;
  const lastOtherY =
    otherFirstNodes.length > 0
      ? otherFirstNodes[otherFirstNodes.length - 1].cy
      : TOP_CY;
  const height = Math.max(
    580,
    lastMainSecondY + 80,
    lastOtherY + 80,
    maxThirdY + 80
  );

  return {
    top: topNode,
    topHasUpline,
    mainSecondary: mainNode,
    otherFirsts: otherFirstNodes,
    mainPathSecond: mainSecondNodes,
    mainPathThird: thirdNodes,
    otherFirstsSecond: otherFirstsSecondNodes,
    connections,
    width: 1200,
    height
  };
}
