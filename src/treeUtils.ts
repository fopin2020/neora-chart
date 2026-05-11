import type { Member } from './types';

export function generateId(): string {
  return 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

export function buildChildrenMap(members: Member[]): Map<string | null, Member[]> {
  const map = new Map<string | null, Member[]>();
  for (const m of members) {
    const key = m.sponsorId;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(m);
  }
  // Sort each child list by name for stable display
  for (const arr of map.values()) {
    arr.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }
  return map;
}

export function buildMemberMap(members: Member[]): Map<string, Member> {
  return new Map(members.map((m) => [m.id, m]));
}

export function getChildren(
  memberId: string | null,
  childMap: Map<string | null, Member[]>
): Member[] {
  return childMap.get(memberId) || [];
}

export function countDescendants(
  memberId: string,
  childMap: Map<string | null, Member[]>
): number {
  const stack = [memberId];
  let count = 0;
  while (stack.length) {
    const id = stack.pop()!;
    const children = childMap.get(id) || [];
    count += children.length;
    for (const c of children) stack.push(c.id);
  }
  return count;
}

export function maxDepth(
  memberId: string,
  childMap: Map<string | null, Member[]>
): number {
  const children = childMap.get(memberId) || [];
  if (children.length === 0) return 0;
  let max = 0;
  for (const c of children) {
    const d = maxDepth(c.id, childMap);
    if (d > max) max = d;
  }
  return 1 + max;
}

// Path from the very root of the chain down to targetId
export function getPathFromRoot(
  targetId: string,
  memberMap: Map<string, Member>
): Member[] {
  const path: Member[] = [];
  let cur = memberMap.get(targetId);
  while (cur) {
    path.unshift(cur);
    if (!cur.sponsorId) break;
    cur = memberMap.get(cur.sponsorId);
  }
  return path;
}

// Detect cycles in sponsor chain (defensive)
export function wouldCreateCycle(
  candidateMemberId: string,
  proposedSponsorId: string | null,
  memberMap: Map<string, Member>
): boolean {
  if (!proposedSponsorId) return false;
  if (proposedSponsorId === candidateMemberId) return true;
  let cur = memberMap.get(proposedSponsorId);
  const seen = new Set<string>();
  while (cur) {
    if (cur.id === candidateMemberId) return true;
    if (seen.has(cur.id)) return true; // already a cycle in the data
    seen.add(cur.id);
    if (!cur.sponsorId) break;
    cur = memberMap.get(cur.sponsorId);
  }
  return false;
}
