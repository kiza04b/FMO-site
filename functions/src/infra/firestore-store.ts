import { Timestamp, type Firestore, type Query, type Transaction } from 'firebase-admin/firestore';
import type { Data, Entry, ListOptions, Store, Tx } from '../domain/store.js';

/** Timestamp (Firestore) -> Date, recursivamente. O domínio só conhece Date. */
export function fromFirestore(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate();
  if (Array.isArray(value)) return value.map(fromFirestore);
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fromFirestore(v)]));
  }
  return value;
}

const convert = (d: FirebaseFirestore.DocumentData): Data => fromFirestore(d) as Data;

/** Adaptador fino: o Firestore converte Date em Timestamp ao gravar. */
export function createFirestoreStore(db: Firestore): Store {
  return {
    runTransaction: <T>(fn: (tx: Tx) => Promise<T>) =>
      db.runTransaction(async (t: Transaction) => {
        const tx: Tx = {
          async get(path) {
            const snap = await t.get(db.doc(path));
            return snap.exists ? convert(snap.data()!) : null;
          },
          async list(collectionPath, options: ListOptions = {}): Promise<Entry[]> {
            let q: Query = db.collection(collectionPath);
            for (const [field, value] of options.where ?? []) q = q.where(field, '==', value);
            if (options.limit) q = q.limit(options.limit);
            const snap = await t.get(q);
            return snap.docs.map((d) => ({ id: d.id, data: convert(d.data()) }));
          },
          set: (path, data) => void t.set(db.doc(path), data),
          update: (path, data) => void t.update(db.doc(path), data),
          create: (path, data) => void t.create(db.doc(path), data),
          delete: (path) => void t.delete(db.doc(path)),
        };
        return fn(tx);
      }),
  };
}
