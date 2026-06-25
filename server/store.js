import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "data");
const ORDERS_FILE = join(DATA_DIR, "orders.json");

function ensureDataDir() {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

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

function writeOrders(orders) {
  ensureDataDir();
  writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), "utf-8");
}

export function getAllOrders() {
  return readOrders();
}

export function getOrderById(id) {
  return readOrders().find(o => o.id === id) || null;
}

export function createOrder(order) {
  const orders = readOrders();
  orders.push(order);
  writeOrders(orders);
  return order;
}

export function updateOrder(id, updates) {
  const orders = readOrders();
  const idx = orders.findIndex(o => o.id === id);
  if (idx === -1) return null;
  orders[idx] = { ...orders[idx], ...updates };
  writeOrders(orders);
  return orders[idx];
}

export function deleteOrder(id) {
  const orders = readOrders();
  const filtered = orders.filter(o => o.id !== id);
  writeOrders(filtered);
  return filtered;
}
