import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type { Member } from './types';

interface NeoraDB extends DBSchema {
  members: {
    key: string;
    value: Member;
    indexes: { 'by-sponsor': string };
  };
  meta: {
    key: string;
    value: any;
  };
}

let dbPromise: Promise<IDBPDatabase<NeoraDB>> | null = null;

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<NeoraDB>('neora-org', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('members')) {
          const store = db.createObjectStore('members', { keyPath: 'id' });
          store.createIndex('by-sponsor', 'sponsorId');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      }
    });
  }
  return dbPromise;
}

export async function getAllMembers(): Promise<Member[]> {
  const db = await getDB();
  return db.getAll('members');
}

export async function saveMember(m: Member): Promise<void> {
  const db = await getDB();
  await db.put('members', m);
}

export async function deleteMember(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('members', id);
}

export async function bulkSave(members: Member[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('members', 'readwrite');
  await Promise.all(members.map((m) => tx.store.put(m)));
  await tx.done;
}

export async function clearAllMembers(): Promise<void> {
  const db = await getDB();
  await db.clear('members');
}

export async function getMeta<T = any>(key: string): Promise<T | undefined> {
  const db = await getDB();
  return (await db.get('meta', key)) as T | undefined;
}

export async function setMeta<T = any>(key: string, value: T): Promise<void> {
  const db = await getDB();
  await db.put('meta', value, key);
}
