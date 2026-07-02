// Cálculo de costos de producción por producto del menú
// Soporta recetas anidadas: productos finales usan ingredientes y productos intermedios

import { getIngredients, getRecipes } from "./inventory.js";
import { getProducts } from "./products.js";

function resolveRecipeItem(item, ingMap, recipes, products, quantity) {
  // item: { id, type, quantity } from recipe
  // quantity: multiplier from parent (default 1 for top-level items)
  const q = item.quantity * quantity;

  if (item.type === "intermediate") {
    const prod = products.find(p => p.id === item.id);
    if (!prod) return { items: [], totalCost: 0 };

    const recipe = recipes.find(r => r.product === prod.name);
    if (!recipe) return { items: [], totalCost: 0 };

    // Resolver recursivamente los ingredientes del intermedio
    let subItems = [];
    let totalCost = 0;

    for (const ri of recipe.ingredients) {
      const resolved = resolveRecipeItem(ri, ingMap, recipes, products, q);
      subItems = subItems.concat(resolved.items);
      totalCost += resolved.totalCost;
    }

    // Cabecera del grupo (producto intermedio)
    return {
      items: [{
        id: item.id,
        name: prod.name,
        unit: "porción",
        quantity: q,
        unitCost: Math.round(totalCost / q) || 0,
        lineCost: Math.round(totalCost),
        level: 0,
        type: "intermediate",
      }, ...subItems.map(i => ({ ...i, level: (i.level || 0) + 1 }))],
      totalCost,
    };
  }

  // Ingrediente crudo
  const ing = ingMap[item.id];
  const name = ing ? ing.name : item.id;
  const unit = ing ? ing.unit : "unidades";
  const unitCost = ing ? (ing.avgCost || 0) : 0;
  const lineCost = unitCost * q;

  return {
    items: [{
      id: item.id,
      name,
      unit,
      quantity: q,
      unitCost: Math.round(unitCost),
      lineCost: Math.round(lineCost),
      level: 0,
      type: "ingredient",
    }],
    totalCost: lineCost,
  };
}

export function calculateCosting() {
  const ingredients = getIngredients();
  const recipes = getRecipes();
  const productsList = getProducts();
  const ingMap = {};
  for (const ing of ingredients) {
    ingMap[ing.id] = ing;
  }

  const result = [];

  for (const recipe of recipes) {
    const prod = productsList.find(p => p.name === recipe.product);
    // Solo productos finales en el costeo
    if (!prod || prod.type !== "final") continue;

    let allItems = [];
    let totalCost = 0;

    for (const item of recipe.ingredients) {
      const resolved = resolveRecipeItem(item, ingMap, recipes, productsList, 1);
      allItems = allItems.concat(resolved.items);
      totalCost += resolved.totalCost;
    }

    const salePrice = prod.salePrice || 0;
    const margin = salePrice - totalCost;
    const marginPercent = salePrice > 0 ? Math.round((margin / salePrice) * 100) : 0;

    result.push({
      product: recipe.product,
      ingredients: allItems,
      totalCost: Math.round(totalCost),
      salePrice,
      margin: Math.round(margin),
      marginPercent,
    });
  }

  return result.sort((a, b) => a.product.localeCompare(b.product));
}
