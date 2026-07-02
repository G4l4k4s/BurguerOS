// URL base de la API. Se puede configurar con VITE_API_URL en .env para producción
const API_URL = import.meta.env.VITE_API_URL || "";

// Cliente HTTP genérico para llamadas a la API REST
// Maneja automáticamente JSON, errores HTTP y CORS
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

/** Obtiene todos los pedidos del servidor */
export function getOrders() {
  return api("/api/orders");
}

/** Envía un pedido nuevo al servidor */
export function createOrder(order) {
  return api("/api/orders", {
    method: "POST",
    body: JSON.stringify(order),
  });
}

/** Actualiza los campos de un pedido (cliente, dirección, items, etc.) */
export function updateOrder(id, data) {
  return api(`/api/orders/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

/** Cambia el estado de un pedido (pending → preparing → ready → delivered) */
export function updateOrderStatus(id, status) {
  return updateOrder(id, { status });
}

/** Elimina un pedido por su ID */
export function deleteOrder(id) {
  return api(`/api/orders/${id}`, {
    method: "DELETE",
  });
}

/** Obtiene el código QR de WhatsApp como data URL para mostrarlo en pantalla */
export function getWhatsAppQR() {
  return api("/api/whatsapp/qr");
}

/** Obtiene la lista completa de ingredientes del inventario */
export function getIngredients() {
  return api("/api/inventory/ingredients");
}

/** Agrega un nuevo ingrediente al inventario */
export function addIngredient(data) {
  return api("/api/inventory/ingredients", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** Actualiza los datos de un ingrediente (nombre, unidad, stock) */
export function updateIngredient(id, data) {
  return api(`/api/inventory/ingredients/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

/** Elimina un ingrediente del inventario */
export function deleteIngredient(id) {
  return api(`/api/inventory/ingredients/${id}`, { method: "DELETE" });
}

/** Obtiene todas las recetas (asignación ingredientes → productos) */
export function getRecipes() {
  return api("/api/inventory/recipes");
}

/** Guarda la receta de un producto (qué ingredientes y cantidades necesita) */
export function setRecipe(product, ingredients) {
  return api(`/api/inventory/recipes/${encodeURIComponent(product)}`, {
    method: "PUT",
    body: JSON.stringify({ ingredients }),
  });
}

/** Calcula la proyección de ingredientes necesarios para una lista de productos
 * @param {Array} orders - [{ product: string, qty: number }]
 */
export function projectIngredients(orders) {
  return api("/api/inventory/project", {
    method: "POST",
    body: JSON.stringify({ orders }),
  });
}

// ─── Compras ─────────────────────────────────────────────────────────

/** Obtiene todos los recibos de compra */
export function getPurchases() {
  return api("/api/inventory/purchases");
}

/** Crea un recibo de compra y actualiza stock automáticamente */
export function createPurchase(data) {
  return api("/api/inventory/purchases", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** Elimina un recibo de compra y revierte el stock */
export function deletePurchase(id) {
  return api(`/api/inventory/purchases/${id}`, { method: "DELETE" });
}

// ─── Costeo ──────────────────────────────────────────────────────────

/** Obtiene el costo de producción de cada producto del menú */
export function getCosting() {
  return api("/api/inventory/costing");
}

// ─── Productos ────────────────────────────────────────────────────────

/** Obtiene todos los productos, opcionalmente filtrados por tipo (final|intermediate) */
export function getProducts(type) {
  const qs = type ? `?type=${type}` : "";
  return api(`/api/products${qs}`);
}

/** Crea un nuevo producto (final o intermedio) */
export function createProduct(data) {
  return api("/api/products", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** Actualiza los datos de un producto */
export function updateProduct(id, data) {
  return api(`/api/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

/** Elimina un producto */
export function deleteProduct(id) {
  return api(`/api/products/${id}`, { method: "DELETE" });
}

/** Produce una cantidad de un producto intermedio (consume insumos, actualiza stock) */
export function produceProduct(intermediateId, quantity) {
  return api("/api/inventory/produce", {
    method: "POST",
    body: JSON.stringify({ intermediateId, quantity }),
  });
}
