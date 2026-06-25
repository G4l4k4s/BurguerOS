const ORDERS_KEY = 'burgeros_orders';

export function loadOrders() {
  try {
    const data = localStorage.getItem(ORDERS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export function saveOrders(orders) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  } catch (e) {
    console.error('Error saving orders:', e);
  }
}

export function updateOrderStatus(orderId, status) {
  const orders = loadOrders();
  const updated = orders.map(o =>
    o.id === orderId ? { ...o, status } : o
  );
  saveOrders(updated);
  return updated;
}

export function deleteOrder(orderId) {
  const orders = loadOrders();
  const filtered = orders.filter(o => o.id !== orderId);
  saveOrders(filtered);
  return filtered;
}

export const STATUS = {
  PENDING: 'pending',
  PREPARING: 'preparing',
  READY: 'ready',
  DELIVERED: 'delivered',
};
