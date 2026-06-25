const API_URL = import.meta.env.VITE_API_URL || "";

async function api(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export function getOrders() {
  return api("/api/orders");
}

export function updateOrderStatus(id, status) {
  return api(`/api/orders/${id}`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
}

export function deleteOrder(id) {
  return api(`/api/orders/${id}`, {
    method: "DELETE",
  });
}

export function getWhatsAppStatus() {
  return api("/api/whatsapp/status");
}

export function getWhatsAppQR() {
  return api("/api/whatsapp/qr");
}
