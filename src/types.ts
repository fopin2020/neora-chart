export interface Member {
  id: string;
  name: string;
  bpNumber: string;
  phone: string;
  birthDate: string; // YYYY-MM-DD
  sponsorId: string | null; // null = top of chain (no upline known)
  active: boolean;
  createdAt: string;
}

export type CircleSize = 1 | 2 | 3 | 4;

export interface MemberInput {
  name: string;
  bpNumber: string;
  phone: string;
  birthDate: string;
  sponsorId: string | null;
}
