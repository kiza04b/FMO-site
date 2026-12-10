import type { Data, Entry, ListOptions, Store, Tx } from '../domain/store.js';

/**
 * Armazenamento em memória que imita as regras de transação do Firestore que importam aqui:
 * - leitura depois de escrita na mesma transação é erro;
 * - escritas só valem no commit (e são atômicas: se uma falha, nenhuma vale);
 * - create falha se existir; update falha se não existir.
 * Só para testes. Não substitui testar contra o emulador (ver docs/TESTING.md).
 */
export class MemoryStore implements Store {
  readonly docs = new Map<string, Data>();
  transactionCount = 0;

  seed(path: string, data: Data): void {
    this.docs.set(path, structuredClone(data));
  }

  read(path: string): Data | undefined {
    const d = this.docs.get(path);
    return d ? structuredClone(d) : undefined;
  }

  count(prefix: string): number {
    return [...this.docs.keys()].filter((k) => k.startsWith(prefix)).length;
  }

  async runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    this.transactionCount++;
    const ops: Array<() => void> = [];
    let wrote = false;
    const store = this;
    const guard = () => {
      if (wrote) throw new Error('Firestore: leituras devem vir antes das escritas na transação');
    };
    const tx: Tx = {
      async get(path) {
        guard();
        return store.read(path) ?? null;
      },
      async list(collectionPath, options: ListOptions = {}): Promise<Entry[]> {
        guard();
        const depth = collectionPath.split('/').length + 1;
        const out: Entry[] = [];
        for (const [path, data] of store.docs) {
          if (!path.startsWith(collectionPath + '/')) continue;
          if (path.split('/').length !== depth) continue;
          if (options.where?.some(([f, v]) => data[f] !== v)) continue;
          out.push({ id: path.split('/').pop()!, data: structuredClone(data) });
          if (options.limit && out.length >= options.limit) break;
        }
        return out;
      },
      set(path, data) {
        wrote = true;
        ops.push(() => void store.docs.set(path, structuredClone(data)));
      },
      update(path, data) {
        wrote = true;
        ops.push(() => {
          const cur = store.docs.get(path);
          if (!cur) throw new Error(`update em documento inexistente: ${path}`);
          store.docs.set(path, { ...cur, ...structuredClone(data) });
        });
      },
      create(path, data) {
        wrote = true;
        ops.push(() => {
          if (store.docs.has(path)) throw new Error(`create em documento existente: ${path}`);
          store.docs.set(path, structuredClone(data));
        });
      },
      delete(path) {
        wrote = true;
        ops.push(() => void store.docs.delete(path));
      },
    };
    const result = await fn(tx);
    // Commit atômico: aplica em uma cópia e só troca se tudo der certo.
    const backup = new Map(store.docs);
    try {
      ops.forEach((op) => op());
    } catch (e) {
      store.docs.clear();
      backup.forEach((v, k) => store.docs.set(k, v));
      throw e;
    }
    return result;
  }
}
