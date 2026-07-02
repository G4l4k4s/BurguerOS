// Mutex simple basado en promesas para operaciones de escritura en archivos
// Evita race conditions cuando múltiples requests modifican el mismo archivo

const locks = new Map();

export async function acquire(key) {
  while (locks.get(key)) {
    await locks.get(key);
  }
  let resolve;
  const promise = new Promise(r => { resolve = r; });
  locks.set(key, promise);
  return resolve;
}

export function release(key, done) {
  if (locks.get(key) === done) {
    locks.delete(key);
  }
}
