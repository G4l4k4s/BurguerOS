// Gestión de recibos de compra de insumos
// Persistencia en purchases.json. Al registrar una compra, actualiza stock y costo promedio de ingredientes.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { getIngredients, updateIngredientStockAndCost } from "./inventory.js";
import { acquire, release } from "./lock.js";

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

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

/** Obtiene todos los recibos de compra */
export function getPurchases() {
  return readJSON("purchases.json", []);
}

/** Crea un recibo de compra y actualiza stock + costo promedio de cada ingrediente */
export async function createPurchase(data) {
  const done = await acquire("purchases");
  try {
    const purchases = getPurchases();
    const items = (data.items || []).map(item => ({
      ingredientId: item.ingredientId,
      ingredientName: item.ingredientName,
      quantity: Number(item.quantity) || 0,
      unitPrice: Number(item.unitPrice) || 0,
      totalCost: (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0),
    })).filter(item => item.ingredientId && item.quantity > 0);

    if (items.length === 0) return null;

    const purchase = {
      id: generateId(),
      supplier: data.supplier || "",
      receiptNumber: data.receiptNumber || "",
      date: data.date || Date.now(),
      items,
      totalCost: items.reduce((s, i) => s + i.totalCost, 0),
      notes: data.notes || "",
      createdAt: Date.now(),
    };

    // Actualizar stock y costo promedio ANTES de guardar la compra
    for (const item of items) {
      await updateIngredientStockAndCost(item.ingredientId, item.quantity, item.unitPrice);
    }

    purchases.push(purchase);
    writeJSON("purchases.json", purchases);

    return purchase;
  } finally {
    release("purchases", done);
  }
}

/** Elimina un recibo de compra y revierte el stock y costo promedio */
export async function deletePurchase(id) {
  const done = await acquire("purchases");
  try {
    const purchases = getPurchases();
    const idx = purchases.findIndex(p => p.id === id);
    if (idx === -1) return false;

    const purchase = purchases[idx];

    // Eliminar la compra ANTES de revertir stock (si crashea, la compra ya no existe pero
    // el stock queda inconsistente — es preferible a tener compra huérfana)
    purchases.splice(idx, 1);
    writeJSON("purchases.json", purchases);

    // Revertir stock y recalcular costo promedio de cada ingrediente
    const ingredients = getIngredients();
    for (const item of purchase.items) {
      const ingIdx = ingredients.findIndex(i => i.id === item.ingredientId);
      if (ingIdx !== -1) {
        ingredients[ingIdx].stock = ingredients[ingIdx].stock - item.quantity;
        if (ingredients[ingIdx].stock <= 0) {
          ingredients[ingIdx].stock = 0;
          ingredients[ingIdx].avgCost = 0;
        } else {
          // Recalcular costo promedio real desde las compras restantes
          let totalQty = 0;
          let totalCost = 0;
          for (const p of purchases) {
            const line = p.items.find(i => i.ingredientId === item.ingredientId);
            if (line) {
              totalQty += line.quantity;
              totalCost += line.quantity * line.unitPrice;
            }
          }
          ingredients[ingIdx].avgCost = totalQty > 0 ? Math.round(totalCost / totalQty) : 0;
        }
      }
    }
    writeJSON("ingredients.json", ingredients);
    return true;
  } finally {
    release("purchases", done);
  }
}
