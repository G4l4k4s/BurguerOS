// Almacenamiento de pedidos en archivo JSON (server/data/orders.json)
// Operaciones CRUD básicas: leer, crear, actualizar y eliminar pedidos

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { acquire, release } from "./lock.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "data");
const ORDERS_FILE = join(DATA_DIR, "orders.json");

/** Asegura que el directorio de datos exista, lo crea si es necesario */
function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

/** Lee todos los pedidos desde el archivo JSON
 * Si el archivo no existe, lo crea con un array vacío
 */
function readOrders() {
  ensureDataDir();
  if (!existsSync(ORDERS_FILE)) {
    writeFileSync(ORDERS_FILE, "[]", "utf-8");
    return [];
  }
  try {
    return JSON.parse(readFileSync(ORDERS_FILE, "utf-8"));
  } catch {
    return [];
  }
}

/** Escribe la lista completa de pedidos en el archivo JSON */
function writeOrders(orders) {
  ensureDataDir();
  writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), "utf-8");
}

/** Retorna todos los pedidos almacenados */
export function getAllOrders() {
  return readOrders();
}

/** Busca un pedido por su ID, retorna null si no existe */
export function getOrderById(id) {
  return readOrders().find(o => o.id === id) || null;
}

/** Agrega un nuevo pedido al archivo */
export async function createOrder(order) {
  const done = await acquire("orders");
  try {
    const orders = readOrders();
    orders.push(order);
    writeOrders(orders);
    return order;
  } finally {
    release("orders", done);
  }
}

/** Actualiza parcialmente un pedido (fusión de campos)
 * Solo permite modificar los campos: status, client, address, items, notes
 * @param {string} id - ID del pedido a actualizar
 * @param {object} updates - Campos a actualizar (ej: { status: "preparing" })
 * @returns {object|null} El pedido actualizado o null si no se encontró
 */
export async function updateOrder(id, updates) {
  const done = await acquire("orders");
  try {
    const ALLOWED = ["status", "client", "address", "items", "notes"];
    const orders = readOrders();
    const idx = orders.findIndex(o => o.id === id);
    if (idx === -1) return null;
    const safe = {};
    for (const key of ALLOWED) {
      if (key in updates) safe[key] = updates[key];
    }
    orders[idx] = { ...orders[idx], ...safe };
    writeOrders(orders);
    return orders[idx];
  } finally {
    release("orders", done);
  }
}

/** Elimina un pedido y retorna la lista actualizada */
export async function deleteOrder(id) {
  const done = await acquire("orders");
  try {
    const orders = readOrders();
    const filtered = orders.filter(o => o.id !== id);
    writeOrders(filtered);
    return filtered;
  } finally {
    release("orders", done);
  }
}
