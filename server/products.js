// Gestión de productos del menú: finales (hamburguesas) e intermedios (carnes preparadas, salsas)
// Persistencia en products.json

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "data");

function ensureDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function readJSON(filename, fallback) {
  const path = resolve(DATA_DIR, filename);
  if (!existsSync(path)) {
    ensureDir();
    writeFileSync(path, JSON.stringify(fallback, null, 2));
    return fallback;
  }
  return JSON.parse(readFileSync(path, "utf-8"));
}

function writeJSON(filename, data) {
  ensureDir();
  writeFileSync(resolve(DATA_DIR, filename), JSON.stringify(data, null, 2));
}

function generateId(name) {
  return name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
}

export function getProducts() {
  return readJSON("products.json", []);
}

export function addProduct(data) {
  if (!data || !data.name || !data.name.trim()) return null;
  const list = getProducts();
  const id = data.id || generateId(data.name);
  if (list.some(p => p.id === id)) return null;
  const product = {
    id,
    name: data.name,
    type: data.type || "final",
    salePrice: data.type === "intermediate" ? null : (data.salePrice ?? 0),
    category: data.category || "",
  };
  list.push(product);
  writeJSON("products.json", list);
  return product;
}

export function updateProduct(id, data) {
  const list = getProducts();
  const idx = list.findIndex(p => p.id === id);
  if (idx === -1) return null;
  list[idx] = { ...list[idx], ...data, id };
  writeJSON("products.json", list);
  return list[idx];
}

export function deleteProduct(id) {
  const list = getProducts();
  const filtered = list.filter(p => p.id !== id);
  if (filtered.length === list.length) return false;
  writeJSON("products.json", filtered);
  return true;
}
