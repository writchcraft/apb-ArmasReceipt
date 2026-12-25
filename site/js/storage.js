// Keeps the database file in IndexedDB, so the ledger is still there after a reload.
const STORE = 'files';
const KEY = 'ledger.sqlite';

function open() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('apb-armas-receipt', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, work) {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = work(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export const loadBytes = () => run('readonly', (store) => store.get(KEY));
export const saveBytes = (bytes) => run('readwrite', (store) => store.put(bytes, KEY));
export const deleteBytes = () => run('readwrite', (store) => store.delete(KEY));
