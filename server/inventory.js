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

/* ── Ingredients ── */

export function getIngredients() {
  return readJSON("ingredients.json", []);
}

export function addIngredient(data) {
  const list = getIngredients();
  const id = data.id || data.name.toLowerCase().replace(/\s+/g, "_");
  if (list.some(i => i.id === id)) return null;
  const ingredient = { id, name: data.name, unit: data.unit || "unidades", stock: data.stock ?? 0 };
  list.push(ingredient);
  writeJSON("ingredients.json", list);
  return ingredient;
}

export function updateIngredient(id, data) {
  const list = getIngredients();
  const idx = list.findIndex(i => i.id === id);
  if (idx === -1) return null;
  list[idx] = { ...list[idx], ...data, id };
  writeJSON("ingredients.json", list);
  return list[idx];
}

export function deleteIngredient(id) {
  const list = getIngredients();
  const filtered = list.filter(i => i.id !== id);
  if (filtered.length === list.length) return false;
  writeJSON("ingredients.json", filtered);
  return true;
}

/* ── Recipes ── */

export function getRecipes() {
  return readJSON("recipes.json", []);
}

export function setRecipe(product, ingredients) {
  const list = getRecipes();
  const idx = list.findIndex(r => r.product === product);
  const entry = { product, ingredients };
  if (idx === -1) list.push(entry);
  else list[idx] = entry;
  writeJSON("recipes.json", list);
  return entry;
}

export function deleteRecipe(product) {
  const list = getRecipes();
  const filtered = list.filter(r => r.product !== product);
  if (filtered.length === list.length) return false;
  writeJSON("recipes.json", filtered);
  return true;
}

/* ── Projection ── */

export function project(orders) {
  const recipes = getRecipes();
  const ingredients = getIngredients();
  const needed = {};

  for (const { product, qty } of orders) {
    const recipe = recipes.find(r => r.product === product);
    if (!recipe) continue;
    for (const ing of recipe.ingredients) {
      needed[ing.id] = (needed[ing.id] || 0) + ing.quantity * qty;
    }
  }

  const stockMap = {};
  for (const ing of ingredients) {
    stockMap[ing.id] = ing.stock || 0;
  }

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
