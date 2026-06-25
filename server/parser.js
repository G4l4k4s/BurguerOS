const PRODUCT_KEYWORDS = {
  "pulled pork": { name: "Pulled Pork", price: 12000 },
  "pulled": { name: "Pulled Pork", price: 12000 },
  "pork": { name: "Pulled Pork", price: 12000 },
  "chicharrón": { name: "Chicharrón", price: 12000 },
  "chicharron": { name: "Chicharrón", price: 12000 },
  "chicha": { name: "Chicharrón", price: 12000 },
  "vegetariana": { name: "Vegetariana", price: 12000 },
  "vegeta": { name: "Vegetariana", price: 12000 },
  "veggie": { name: "Vegetariana", price: 12000 },
};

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
    /(?:dirección|dir|direccion|dirección:\s*|dir:\s*)([^,;]+)/i,
    /(?:para\s+la\s+)((?:calle|cra|carrera|kr|kra|av|avenida|av|diagonal|transversal|clle|cal)\s*\d+[^,;]*(?:#\s*\d+\s*[-–—]\s*\d+)?(?:[^,;]*)?)/i,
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
  const items = [];
  const productKeys = Object.keys(PRODUCT_KEYWORDS).sort((a, b) => b.length - a.length);

  const seen = new Set();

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
      const mods = extractModifications(text);
      items.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9),
        product: product.name,
        quantity: qty,
        unitPrice: product.price,
        modifications: mods,
      });
    }
  }

  if (items.length === 0) {
    const genericItemPattern = /(\d+)\s*(?:de\s*)?(hamburguesa|burger|sandwich|sanduche|sandwich|perro|hot dog)/gi;
    let match;
    while ((match = genericItemPattern.exec(text)) !== null) {
      items.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9) + Math.random().toString(36).slice(2, 5),
        product: "Pulled Pork",
        quantity: parseInt(match[1]),
        unitPrice: 12000,
        modifications: "Producto no identificado, se asigna Pulled Pork por defecto",
      });
    }
  }

  return items;
}

function extractModifications(text) {
  const mods = [];

  const modPatterns = [
    /sin\s+(\w+)/gi,
    /extra\s+(\w+)/gi,
    /con\s+(\w+)/gi,
    /poco\s+(\w+)/gi,
    /mucho\s+(\w+)/gi,
    /sin\s+(cebolla|queso|tomate|lechuga|salsa|mayonesa|mostaza|kétchup|ketchup)/gi,
    /extra\s+(cebolla|queso|tomate|lechuga|salsa|carne|pollo|tocineta|tocino)/gi,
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

export function parseWhatsAppMessage(messageBody, senderNumber, senderName) {
  const text = messageBody.trim();
  if (!text) return null;

  const items = extractItems(text);
  const address = extractAddress(text);
  const customerName = extractCustomerName(text) || senderName || "Cliente WhatsApp";
  const notes = text.replace(/\s+/g, " ").trim();

  if (items.length === 0) return null;

  return {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9),
    client: customerName,
    address,
    items,
    status: "pending",
    source: "whatsapp",
    senderNumber,
    notes,
    createdAt: Date.now(),
  };
}
