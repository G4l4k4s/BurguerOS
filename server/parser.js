// Parseador NLP (Natural Language Processing) para mensajes de WhatsApp
// Extrae: productos del menú, nombre del cliente, dirección de entrega y modificaciones

import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const PRODUCTS_PATH = resolve(__dirname, "data", "products.json");

let _cachedProducts = null;
let _cachedKeywordMap = null;
let _cachedDefaultProduct = null;
let _cacheTime = 0;
const CACHE_TTL = 5000;

function loadProducts() {
  const mtime = existsSync(PRODUCTS_PATH) ? Date.now() : 0;
  if (_cachedProducts && mtime - _cacheTime < CACHE_TTL) return _cachedProducts;
  if (!existsSync(PRODUCTS_PATH)) {
    _cachedProducts = [];
    _cacheTime = Date.now();
    return _cachedProducts;
  }
  _cachedProducts = JSON.parse(readFileSync(PRODUCTS_PATH, "utf-8"));
  _cacheTime = Date.now();
  _cachedKeywordMap = null;
  _cachedDefaultProduct = null;
  return _cachedProducts;
}

function buildKeywordMap() {
  if (_cachedKeywordMap) return _cachedKeywordMap;
  const products = loadProducts();
  const map = {};
  for (const p of products) {
    if (p.type !== "final") continue;
    const keywords = [p.name.toLowerCase()];
    if (p.id === "pulled_pork") keywords.push("pulled", "pork");
    if (p.id === "chicharron") keywords.push("chicharrón", "chicha");
    if (p.id === "vegetariana") keywords.push("vegeta", "veggie");
    if (p.id === "mexicana") keywords.push("mexi");
    for (const kw of keywords) {
      map[kw] = { name: p.name, price: p.salePrice || 0 };
    }
  }
  _cachedKeywordMap = map;
  return map;
}

function getDefaultProduct() {
  if (_cachedDefaultProduct) return _cachedDefaultProduct;
  const products = loadProducts();
  _cachedDefaultProduct = products.find(p => p.type === "final") || null;
  return _cachedDefaultProduct;
}

function extractCustomerName(text) {
  const namePatterns = [
    /(?:soy|nombre|me llamo|para)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]+)?)/i,
    /(?:cliente|cliente:\s*)([A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]+)?)/i,
  ];
  for (const pattern of namePatterns) {
    const match = text.match(pattern);
    if (match) return match[1].trim();
  }
  return "Cliente WhatsApp";
}

function extractAddress(text) {
  const addressPatterns = [
    /(?:dirección|dir|direccion)\s*:\s*([^,;]+)/i,
    /(?:para\s+la\s+)((?:calle|cra|carrera|kr|kra|av|avenida|diagonal|transversal|clle|cal)\s*\d+[^,;]*(?:#\s*\d+\s*[-–—]\s*\d+)?(?:[^,;]*)?)/i,
    /(?:envío|entrega|domicilio|llevar\s+a|para\s+)((?:calle|cra|carrera|kr|kra|av|avenida|clle|cal|diagonal|transversal)\s*\d+[^,;]*(?:#\s*\d+\s*[-–—]\s*\d+)?(?:[^,;]*)?)/i,
    /(?:cra?\.?\s*\d+\s*#\s*\d+\s*[-–—]\s*\d+)|(?:calle\s*\d+\s*#\s*\d+\s*[-–—]\s*\d+)|(?:cll?\s*\d+\s*#\s*\d+\s*[-–—]\s*\d+)|(?:kr?\s*\d+\s*#\s*\d+\s*[-–—]\s*\d+)/i,
    /(?:carrera\s*\d+\s*#\s*\d+\s*[-–—]\s*\d+)/i,
  ];
  for (const pattern of addressPatterns) {
    const match = text.match(pattern);
    if (match) return match[0].trim();
  }
  return "Sin dirección";
}

function extractItems(text) {
  const PRODUCT_KEYWORDS = buildKeywordMap();
  const items = [];
  const productKeys = Object.keys(PRODUCT_KEYWORDS).sort((a, b) => b.length - a.length);
  const seen = new Set();
  const globalMods = extractModifications(text);

  for (const keyword of productKeys) {
    const product = PRODUCT_KEYWORDS[keyword];
    const key = product.name;
    if (seen.has(key)) continue;

    const regex1 = new RegExp(`(\\d+)\\s*(?:de\\s*)?${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, "i");
    const regex2 = new RegExp(`${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(?:x\\s*)?(\\d+)`, "i");

    let match = text.match(regex1);
    let qty = match ? parseInt(match[1]) : null;

    if (!qty) {
      match = text.match(regex2);
      qty = match ? parseInt(match[1]) : null;
    }

    if (qty !== null) {
      seen.add(key);
      items.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9),
        product: product.name,
        quantity: qty,
        unitPrice: product.price,
        modifications: globalMods,
      });
    }
  }

  if (items.length === 0) {
      const genericItemPattern = /(\d+)\s*(?:de\s*)?(hamburguesa|burger|sandwich|sanduche|sandwich|perro|hot dog)/gi;
    let match;
    while ((match = genericItemPattern.exec(text)) !== null) {
      const defaultProduct = getDefaultProduct();
      items.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9) + Math.random().toString(36).slice(2, 5),
        product: defaultProduct ? defaultProduct.name : "Pulled Pork",
        quantity: parseInt(match[1]),
        unitPrice: defaultProduct ? defaultProduct.salePrice || 12000 : 12000,
        modifications: "Producto no identificado, se asigna por defecto",
      });
    }
  }

  return items;
}

function extractModifications(text) {
  const mods = [];

  const modPatterns = [
    /sin\s+(cebolla|queso|tomate|lechuga|salsa|mayonesa|mostaza|kétchup|ketchup|carne|pollo|tocineta|tocino|pan)/gi,
    /extra\s+(cebolla|queso|tomate|lechuga|salsa|carne|pollo|tocineta|tocino|pan|verduras|champiñones)/gi,
    /poco\s+(cebolla|queso|tomate|lechuga|salsa|sal|picante)/gi,
    /mucho\s+(cebolla|queso|tomate|lechuga|salsa|carne|pollo)/gi,
  ];

  for (const pattern of modPatterns) {
    const matches = [...text.matchAll(pattern)];
    for (const m of matches) {
      mods.push(m[0].toLowerCase());
    }
  }

  return [...new Set(mods)].join(", ");
}

export { extractItems, extractCustomerName, extractAddress, extractModifications };
