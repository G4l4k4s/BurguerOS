// Gestión de inventario: ingredientes, recetas y proyección de insumos
// Persistencia en archivos JSON (ingredients.json, recipes.json)

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { getProducts } from "./products.js";
import { acquire, release } from "./lock.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "data");

/** Asegura que el directorio de datos exista */
function ensureDir() {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

/** Lee un archivo JSON con un valor por defecto si no existe */
function readJSON(filename, fallback) {
  const path = resolve(DATA_DIR, filename);
  if (!existsSync(path)) {
    ensureDir();
    writeFileSync(path, JSON.stringify(fallback, null, 2));
    return fallback;
  }
  return JSON.parse(readFileSync(path, "utf-8"));
}

/** Escribe datos en un archivo JSON */
function writeJSON(filename, data) {
  ensureDir();
  writeFileSync(resolve(DATA_DIR, filename), JSON.stringify(data, null, 2));
}

// ─── CRUD de Ingredientes ──────────────────────────────────────────

/** Obtiene todos los ingredientes, asegurando campos de costo y stock */
export function getIngredients() {
  const list = readJSON("ingredients.json", []);
  return list.map(i => ({
    ...i,
    stock: i.stock ?? 0,
    avgCost: i.avgCost ?? 0,
    lastPurchasePrice: i.lastPurchasePrice ?? 0,
  }));
}

/** Agrega un nuevo ingrediente. El ID se genera a partir del nombre (lowercase + guiones bajos)
 * Retorna null si ya existe un ingrediente con el mismo ID
 */
export async function addIngredient(data) {
  const done = await acquire("ingredients");
  try {
    const list = getIngredients();
    const id = data.id || data.name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");
    if (list.some(i => i.id === id)) return null;
    const ingredient = { id, name: data.name, unit: data.unit || "unidades", stock: data.stock ?? 0, avgCost: 0, lastPurchasePrice: 0 };
    list.push(ingredient);
    writeJSON("ingredients.json", list);
    return ingredient;
  } finally {
    release("ingredients", done);
  }
}

/** Actualiza parcialmente un ingrediente (fusión de campos) */
export async function updateIngredient(id, data) {
  const done = await acquire("ingredients");
  try {
    const list = getIngredients();
    const idx = list.findIndex(i => i.id === id);
    if (idx === -1) return null;
    list[idx] = { ...list[idx], ...data, id };
    writeJSON("ingredients.json", list);
    return list[idx];
  } finally {
    release("ingredients", done);
  }
}

/** Elimina un ingrediente por ID. Retorna true si se eliminó, false si no existía */
export async function deleteIngredient(id) {
  const done = await acquire("ingredients");
  try {
    const list = getIngredients();
    const filtered = list.filter(i => i.id !== id);
    if (filtered.length === list.length) return false;
    writeJSON("ingredients.json", filtered);
    return true;
  } finally {
    release("ingredients", done);
  }
}

// ─── CRUD de Recetas ───────────────────────────────────────────────

/** Obtiene todas las recetas */
export function getRecipes() {
  return readJSON("recipes.json", []);
}

/** Guarda la receta de un producto (reemplaza si ya existe) */
export async function setRecipe(product, ingredients) {
  const done = await acquire("recipes");
  try {
    const list = getRecipes();
    const idx = list.findIndex(r => r.product === product);
    const entry = { product, ingredients };
    if (idx === -1) list.push(entry);
    else list[idx] = entry;
    writeJSON("recipes.json", list);
    return entry;
  } finally {
    release("recipes", done);
  }
}

// ─── Proyección de Insumos ─────────────────────────────────────────

/** Calcula los ingredientes requeridos para producir una lista de productos
 * Compara contra el stock actual y determina qué falta comprar
 * Soporta recetas anidadas (productos intermedios)
 * @param {Array} orders - [{ product: string, qty: number }]
 * @returns {Array} [{ id, name, unit, required, stock, toBuy }]
 */
export function project(orders) {
  const recipes = getRecipes();
  const ingredients = getIngredients();

  // Cargar productos intermedios para resolver recetas anidadas
  const allProducts = getProducts();
  const intermediateProducts = allProducts.filter(p => p.type === "intermediate");

  const needed = {};

  function addRecipeRequirements(product, qty, visited = new Set()) {
    const recipe = recipes.find(r => r.product === product);
    if (!recipe || visited.has(product)) return;
    visited.add(product);

    for (const item of recipe.ingredients) {
      if (item.type === "intermediate") {
        const prod = intermediateProducts.find(p => p.id === item.id);
        if (prod) {
          addRecipeRequirements(prod.name, item.quantity * qty, visited);
        }
      } else {
        needed[item.id] = (needed[item.id] || 0) + item.quantity * qty;
      }
    }
  }

  for (const { product, qty } of orders) {
    addRecipeRequirements(product, qty);
  }

  // Mapa de stock actual por ingrediente
  const stockMap = {};
  for (const ing of ingredients) {
    stockMap[ing.id] = ing.stock || 0;
  }

  // Consolidar resultado con todos los ingredientes (incluso los que no se necesitan)
  const result = [];
  const allIds = [...new Set([...Object.keys(needed), ...ingredients.map(i => i.id)])];

  for (const id of allIds) {
    const ing = ingredients.find(i => i.id === id);
    const req = needed[id] || 0;
    const stock = stockMap[id] || 0;
    const toBuy = Math.max(0, req - stock);
    result.push({
      id,
      name: ing ? ing.name : id,
      unit: ing ? ing.unit : "unidades",
      required: req,
      stock,
      toBuy,
    });
  }

  return result.sort((a, b) => a.name.localeCompare(b.name));
}

// ─── Costos de ingredientes ──────────────────────────────────────────

/** Actualiza el stock y el costo promedio ponderado de un ingrediente
 * Se llama al registrar una compra
 */
export async function updateIngredientStockAndCost(id, quantity, unitPrice) {
  const done = await acquire("ingredients");
  try {
    const list = getIngredients();
    const idx = list.findIndex(i => i.id === id);
    if (idx === -1) return null;

    const ing = list[idx];
    const totalStock = ing.stock + quantity;
    const totalCost = (ing.stock * ing.avgCost) + (quantity * unitPrice);
    const avgCost = totalStock > 0 ? Math.round(totalCost / totalStock) : 0;

    list[idx] = {
      ...ing,
      stock: totalStock,
      avgCost,
      lastPurchasePrice: unitPrice,
    };

    writeJSON("ingredients.json", list);
    return list[idx];
  } finally {
    release("ingredients", done);
  }
}

/** Persiste el listado completo de ingredientes (usado por produce para escritura atómica) */
export function persistIngredients(list) {
  writeJSON("ingredients.json", list);
}

/** Consume stock de un ingrediente sin alterar su costo promedio */
export async function consumeStock(id, quantity) {
  const done = await acquire("ingredients");
  try {
    const list = getIngredients();
    const idx = list.findIndex(i => i.id === id);
    if (idx === -1) return null;
    list[idx].stock = Math.max(0, list[idx].stock - quantity);
    writeJSON("ingredients.json", list);
    return list[idx];
  } finally {
    release("ingredients", done);
  }
}

/** Produce una cantidad de un producto intermedio: actualiza stock + costo promedio */
export async function produceIntermediate(intermediateId, quantity, batchCost) {
  const done = await acquire("ingredients");
  try {
    const list = getIngredients();
    const idx = list.findIndex(i => i.id === intermediateId);
    if (idx === -1) return null;

    const ing = list[idx];
    const totalStock = ing.stock + quantity;
    const totalCost = (ing.stock * ing.avgCost) + batchCost;
    const avgCost = totalStock > 0 ? Math.round(totalCost / totalStock) : 0;

    list[idx] = {
      ...ing,
      stock: totalStock,
      avgCost,
      lastPurchasePrice: quantity > 0 ? Math.round(batchCost / quantity) : 0,
    };

    writeJSON("ingredients.json", list);
    return list[idx];
  } finally {
    release("ingredients", done);
  }
}
