// Cliente WhatsApp Web usando whatsapp-web.js (Puppeteer)
// Maneja: autenticación QR, recepción de mensajes, conversación multi-paso,
// creación de pedidos y envío de notificaciones de estado

import { createRequire } from "module";
const { Client, LocalAuth } = createRequire(import.meta.url)("whatsapp-web.js");
import { createOrder } from "./store.js";
import { extractItems, extractCustomerName, extractAddress, extractModifications } from "./parser.js";

/** Genera un ID único para el pedido */
function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

let client = null;
let isReady = false;
let isPaused = false;
let isInitializing = false;
let qrCodeData = null;         // String del código QR generado por WhatsApp
let qrDataUrlCache = null;     // Data URL cachead del QR (evita regenerar)
let readyAt = null;            // Timestamp de cuando el cliente se conectó
const processedIds = [];       // IDs de mensajes ya procesados (array como cola para purge FIFO)
const processedSet = new Set(); // Set para búsqueda O(1)
const MAX_PROCESSED = 10000;
const PURGE_BATCH = 1000;
const welcomedUsers = new Set(); // Usuarios que ya recibieron el mensaje de bienvenida
const conversationState = new Map(); // Estado de conversaciones multi-paso por número
let qrListeners = [];
let readyListeners = [];
let newOrderListeners = [];
let pausedListeners = [];
let initializingListeners = [];
let initErrorListeners = [];

// ─── Registro de listeners (usados por server/index.js) ─────────────

export function onQr(cb) {
  qrListeners.push(cb);
  if (qrCodeData) cb(qrCodeData);
  return () => { qrListeners = qrListeners.filter(l => l !== cb); };
}

export function onReady(cb) {
  readyListeners.push(cb);
  if (isReady) cb();
  return () => { readyListeners = readyListeners.filter(l => l !== cb); };
}

export function onNewOrder(cb) {
  newOrderListeners.push(cb);
  return () => { newOrderListeners = newOrderListeners.filter(l => l !== cb); };
}

export function onPaused(cb) {
  pausedListeners.push(cb);
  if (isPaused) cb();
  return () => { pausedListeners = pausedListeners.filter(l => l !== cb); };
}

export function onInitializing(cb) {
  initializingListeners.push(cb);
  if (isInitializing) cb();
  return () => { initializingListeners = initializingListeners.filter(l => l !== cb); };
}

export function onInitializationError(cb) {
  initErrorListeners.push(cb);
  return () => { initErrorListeners = initErrorListeners.filter(l => l !== cb); };
}

/** Retorna el estado actual del cliente WhatsApp */
export function getStatus() {
  return { isReady, hasQr: !!qrCodeData, isPaused, isInitializing, qr: qrCodeData, qrDataUrl: qrDataUrlCache };
}

/** Actualiza la caché de la data URL del QR */
export function setQrDataUrl(dataUrl) {
  qrDataUrlCache = dataUrl;
}

/** Pausa el cliente: destruye la sesión actual y limpia estados */
export function pauseClient() {
  if (!client) return;
  isPaused = true;
  isReady = false;
  isInitializing = false;
  qrCodeData = null;
  readyAt = null;
  processedIds.length = 0;
  processedSet.clear();
  welcomedUsers.clear();
  conversationState.clear();
  client.destroy();
  client = null;
  pausedListeners.forEach(cb => cb());
}

/** Reanuda el cliente: inicia una nueva sesión */
export function resumeClient() {
  if (client) return;
  isPaused = false;
  startClient();
}

/** Reinicia el cliente WhatsApp desde cero (destruye sesión actual y genera QR nuevo) */
export async function restartClient() {
  if (client) {
    isReady = false;
    isInitializing = false;
    qrCodeData = null;
    qrDataUrlCache = null;
    readyAt = null;
    processedIds.length = 0;
    processedSet.clear();
    welcomedUsers.clear();
    conversationState.clear();
    try {
      await client.destroy();
    } catch (e) {
      console.warn("Error destroying client:", e.message);
    }
    client = null;
  }
  isPaused = false;
  startClient();
}

/** Inicializa el cliente de WhatsApp Web con autenticación local */
export function startClient() {
  if (client) return;

  isInitializing = true;
  console.log("🔧 WhatsApp: creando cliente...");
  initializingListeners.forEach(cb => cb());

  client = new Client({
    authStrategy: new LocalAuth({ clientId: "burgeros" }),
    puppeteer: {
      headless: true,
      protocolTimeout: 120_000,
      timeout: 120_000,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--no-first-run",
        "--disable-gpu",
        "--disable-software-rasterizer",
        "--disable-blink-features=AutomationControlled",
      ],
    },
  });

  // Evento: código QR generado para escanear
  client.on("qr", (qr) => {
    console.log("🔐 WhatsApp: QR generado");
    isInitializing = false;
    qrCodeData = qr;
    qrDataUrlCache = null; // invalidar caché, se regenerará al solicitarlo
    qrListeners.forEach(cb => cb(qr));
  });

  // Evento: cliente listo y conectado
  client.on("ready", () => {
    console.log("✅ WhatsApp: cliente listo");
    isInitializing = false;
    isReady = true;
    qrCodeData = null;
    readyAt = Date.now();
    readyListeners.forEach(cb => cb());
  });

  // ─── Manejador principal de mensajes entrantes ─────────────────
  // Implementa una máquina de estados para conversaciones multi-paso:
  //   1. Recibe productos del menú
  //   2. Pregunta nombre si falta
  //   3. Pregunta dirección si falta
  //   4. Pregunta modificaciones
  //   5. Confirma y crea el pedido
  client.on("message", async (message) => {
    if (message.fromMe) return;                          // Ignorar mensajes propios
    if (message.from.includes("status@broadcast")) return; // No procesar estados
    if (message.from.includes("group")) return;           // Ignorar grupos
    if (readyAt && message.timestamp * 1000 < readyAt - 3000) return; // Ignorar mensajes previos a conexión
    if (processedSet.has(message.id._serialized)) return; // Evitar duplicados
    processedIds.push(message.id._serialized);
    processedSet.add(message.id._serialized);
    if (processedIds.length > MAX_PROCESSED) {
      const removed = processedIds.splice(0, PURGE_BATCH);
      for (const id of removed) processedSet.delete(id);
    }

    const senderNumber = message.from.replace("@c.us", "");
    const text = message.body.trim();
    if (!text) return;

    // Obtener o inicializar estado de conversación para este remitente
    const state = conversationState.get(senderNumber) || { step: "items", items: null, client: null, address: null };

    // ── Paso: esperando nombre ──
    if (state.step === "name") {
      const parsed = extractCustomerName(text);
      state.client = parsed !== "Cliente WhatsApp" ? parsed : text;

      if (state.address) {
        state.step = "mods";
        conversationState.set(senderNumber, state);
        const itemsList = state.items
          .map(i => `  • ${i.quantity}x ${i.product}${i.modifications ? ` (${i.modifications})` : ""}`)
          .join("\n");
        await message.reply(
          "📋 *Tu pedido:*\n\n" +
          `${itemsList}\n\n` +
          `📍 *Dirección:* ${state.address}\n\n` +
          "¿Quieres agregar o quitar algo a tus productos? 🤔\n" +
          "Responde *no* si está bien así."
        );
      } else {
        state.step = "address";
        conversationState.set(senderNumber, state);
        await message.reply("¿Cuál es tu dirección de entrega?");
      }
      return;
    }

    // ── Paso: esperando dirección ──
    if (state.step === "address") {
      const parsed = extractAddress(text);
      state.address = parsed !== "Sin dirección" ? parsed : text;
      state.step = "mods";
      conversationState.set(senderNumber, state);

      const itemsList = state.items
        .map(i => `  • ${i.quantity}x ${i.product}${i.modifications ? ` (${i.modifications})` : ""}`)
        .join("\n");

      await message.reply(
        "📋 *Tu pedido:*\n\n" +
        `${itemsList}\n\n` +
        `📍 *Dirección:* ${state.address}\n\n` +
        "¿Quieres agregar o quitar algo a tus productos? 🤔\n" +
        "Responde *no* si está bien así."
      );
      return;
    }

    // ── Paso: esperando confirmación o modificaciones ──
    if (state.step === "mods") {
      const noWords = /^(no|todo bien|así está bien|así|nada|no gracias|ok|okay|dale|listo|si así)$/i;
      if (noWords.test(text.trim())) {
        const order = createFinalOrder(state, senderNumber, text);
        const saved = await createOrder(order);
        newOrderListeners.forEach(cb => cb(saved));
        conversationState.delete(senderNumber);
        await message.reply(generateConfirmation(order));
        return;
      }

      const newMods = extractModifications(text);
      const newItems = extractItems(text);

      if (newMods) {
        state.items = state.items.map(i => {
          const existing = i.modifications ? i.modifications + ", " : "";
          return { ...i, modifications: existing + newMods };
        });
      }

      if (newItems.length > 0) {
        for (const ni of newItems) {
          const existing = state.items.find(i => i.product === ni.product);
          if (existing) {
            existing.quantity += ni.quantity;
          } else {
            state.items.push(ni);
          }
        }
      }

      // Aplicar modificaciones y volver a preguntar (no confirmar automáticamente)
      state.step = "mods";
      conversationState.set(senderNumber, state);

      const itemsList = state.items
        .map(i => `  • ${i.quantity}x ${i.product}${i.modifications ? ` (${i.modifications})` : ""}`)
        .join("\n");

      let responseText =
        "📋 *Tu pedido actualizado:*\n\n" +
        `${itemsList}\n\n` +
        `📍 *Dirección:* ${state.address}\n\n`;

      if (newMods || newItems.length > 0) {
        responseText += "✅ ¡Modificaciones aplicadas!\n\n";
      }

      responseText += "¿Quieres agregar o quitar algo más? 🤔\n" +
        "Responde *no* si está bien así.";

      await message.reply(responseText);
      return;
    }

    // ── Primer mensaje: intentar extraer todo del texto ──
    const rawItems = extractItems(text);
    const rawName = extractCustomerName(text);
    const rawAddress = extractAddress(text);

    const hasItems = rawItems.length > 0;
    const hasName = rawName !== "Cliente WhatsApp";
    const hasAddress = rawAddress !== "Sin dirección";

    const name = hasName ? rawName : state.client;
    const address = hasAddress ? rawAddress : state.address;

    // Caso completo: productos + nombre + dirección en un solo mensaje
    if (hasItems && name && address) {
      const order = {
        id: generateId(),
        client: name,
        address,
        items: rawItems,
        status: "pending",
        source: "whatsapp",
        senderNumber,
        notes: text,
        createdAt: Date.now(),
      };

      const saved = await createOrder(order);
      newOrderListeners.forEach(cb => cb(saved));
      conversationState.delete(senderNumber);

      await message.reply(generateConfirmation(order));
      return;
    }

    // Sin productos detectados → dar bienvenida o pedir que especifique
    if (!hasItems) {
      if (!state.items) {
        if (!welcomedUsers.has(senderNumber)) {
          welcomedUsers.add(senderNumber);
          await message.reply(
            "👋 *Hola! Bienvenido a BurgerOS*\n\n" +
            "Para pedir, dime cuántos y cuáles productos quieres\n\n" +
            "🍔 *Menú:*\n" +
            "• Pulled Pork  — $12,000\n" +
            "• Chicharrón   — $12,000\n" +
            "• Vegetariana  — $12,000\n\n" +
            "📝 *Ejemplo:* `2 Pulled Pork, 1 Chicharrón`"
          );
        } else {
          await message.reply(
            "No entendí los productos. Escribí algo como:\n" +
            "`2 Pulled Pork, 1 Vegetariana`"
          );
        }
        return;
      }
    }

    // Productos detectados pero falta nombre → preguntar
    if (hasItems && !name) {
      conversationState.set(senderNumber, { step: "name", items: rawItems, client: null, address });
      await message.reply("¿Cuál es tu nombre?");
      return;
    }

    // Productos y nombre listos, falta dirección → preguntar
    if (hasItems && name && !address) {
      conversationState.set(senderNumber, { step: "address", items: rawItems, client: name, address: null });
      await message.reply("¿Cuál es tu dirección de entrega?");
      return;
    }

    // Información incompleta → notificar qué falta
    conversationState.set(senderNumber, { step: null, items: rawItems || state.items, client: name, address });
    const missing = [];
    if (!name) missing.push("nombre");
    if (!address) missing.push("dirección");
    await message.reply(`Falta: ${missing.join(", ")}. Por favor completa la información.`);
  });

  // Evento: desconexión del cliente
  client.on("disconnected", () => {
    isReady = false;
    qrCodeData = null;
    readyAt = null;
  });

  // Evento: fallo de autenticación
  client.on("auth_failure", (msg) => {
    console.error("WhatsApp auth failure:", msg);
  });

  // Inicializar cliente
  client.initialize().catch(err => {
    console.error("WhatsApp client initialization failed:", err.message);
    isInitializing = false;
    qrCodeData = null;
    initErrorListeners.forEach(cb => cb(err.message));
  });

  return client;
}

/** Envía un mensaje de texto a un número de WhatsApp */
export async function sendMessage(to, message) {
  if (!client || !isReady) throw new Error("WhatsApp no conectado");
  const chatId = `${to}@c.us`;
  await client.sendMessage(chatId, message);
}

/** Construye el objeto de pedido final a partir del estado de conversación */
function createFinalOrder(state, senderNumber, notes) {
  return {
    id: generateId(),
    client: state.client,
    address: state.address,
    items: state.items,
    status: "pending",
    source: "whatsapp",
    senderNumber,
    notes,
    createdAt: Date.now(),
  };
}

/** Genera el mensaje de confirmación que se envía al cliente por WhatsApp */
function generateConfirmation(order) {
  const itemsList = order.items
    .map(i => {
      let line = `  • ${i.quantity}x ${i.product} — $${(i.unitPrice * i.quantity).toLocaleString("es-CO")}`;
      if (i.modifications) line += `\n       _${i.modifications}_`;
      return line;
    })
    .join("\n");

  const total = order.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

  return (
    "✅ *Pedido recibido!*\n\n" +
    `👤 *Cliente:* ${order.client}\n` +
    `📍 *Dirección:* ${order.address}\n\n` +
    `*Productos:*\n${itemsList}\n\n` +
    `💰 *Total:* $${total.toLocaleString("es-CO")}\n\n` +
    "⏳ Tu pedido está *pendiente*. Te notificaremos cuando cambie el estado.\n" +
    "¡Gracias por tu compra! 🍔🔥"
  );
}
