// Sicherheitskopie der Gedanken auf demselben Gerät (IndexedDB, die Datenbank im Browser).
// Warum? localStorage ist sofort lesbar, aber manche Browser schreiben es erst nach ein paar Sekunden
// wirklich fest. Stürzt das Handy genau dann ab, wäre der letzte Satz weg. "strict" heißt: sofort fest speichern.
// Geht hier etwas schief, macht die App ohne Sicherheitskopie weiter.

export type Backup = { rev: number; list: string | null; draft: string | null };

const STORE = "copies";
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("laurive-thoughts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      request.result.onclose = () => (opening = null);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = null; // beim nächsten Mal neu versuchen
    throw error;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode, { durability: "strict" });
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } catch {
    return undefined;
  }
}

export const readBackup = (userId: string) => run<Backup | undefined>("readonly", (store) => store.get(userId));
export const writeBackup = (userId: string, copy: Backup) => void run("readwrite", (store) => store.put(copy, userId));
export const removeBackup = (userId: string) => void run("readwrite", (store) => store.delete(userId));
