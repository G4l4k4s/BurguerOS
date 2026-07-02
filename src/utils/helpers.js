// Funciones auxiliares de uso general en toda la aplicación

/** Genera un ID único usando timestamp base36 + número aleatorio base36
 * Formato: ej. "m8vz2p9x1k3d8q" — sin guiones, corto y único
 */
export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

/** Formatea un número como moneda colombiana (COP)
 * Ejemplo: 14000 → "$ 14.000"
 */
export function formatCurrency(amount) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
  }).format(amount);
}

/** Formatea un timestamp como fecha y hora legible en español colombiano
 * Ejemplo: 170000000000 → "14 nov. 2023, 5:33 p. m."
 */
export function formatDate(timestamp) {
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}
