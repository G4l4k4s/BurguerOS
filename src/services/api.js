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

export function createOrder(order) {
  return api("/api/orders", {
    method: "POST",
    body: JSON.stringify(order),
  });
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

export function getIngredients() {
  return api("/api/inventory/ingredients");
}

export function addIngredient(data) {
  return api("/api/inventory/ingredients", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateIngredient(id, data) {
  return api(`/api/inventory/ingredients/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function deleteIngredient(id) {
  return api(`/api/inventory/ingredients/${id}`, { method: "DELETE" });
}

export function getRecipes() {
  return api("/api/inventory/recipes");
}

export function setRecipe(product, ingredients) {
  return api(`/api/inventory/recipes/${encodeURIComponent(product)}`, {
    method: "PUT",
    body: JSON.stringify({ ingredients }),
  });
}

export function projectIngredients(orders) {
  return api("/api/inventory/project", {
    method: "POST",
    body: JSON.stringify({ orders }),
  });
}
