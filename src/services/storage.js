// Persistencia local de pedidos en localStorage (estrategia offline-first)
// Los pedidos se guardan localmente y se sincronizan con el servidor cuando está disponible

const ORDERS_KEY = 'burgeros_orders';

/** Carga los pedidos guardados en localStorage
 * Si no hay datos o hay un error, retorna un array vacío
 */
export function loadOrders() {
  try {
    const data = localStorage.getItem(ORDERS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

/** Guarda la lista de pedidos en localStorage
 * @param {Array} orders - Lista de pedidos a persistir
 */
export function saveOrders(orders) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  } catch (e) {
    console.error('Error saving orders:', e);
  }
}
