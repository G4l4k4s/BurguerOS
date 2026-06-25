import { createRequire } from "module";
const { Client, LocalAuth } = createRequire(import.meta.url)("whatsapp-web.js");
import { createOrder } from "./store.js";
import { extractItems, extractCustomerName, extractAddress, extractModifications } from "./parser.js";

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

let client = null;
let isReady = false;
let isPaused = false;
let qrCodeData = null;
let readyAt = null;
const processedIds = new Set();
const welcomedUsers = new Set();
const conversationState = new Map();
let qrListeners = [];
let readyListeners = [];
let newOrderListeners = [];
let pausedListeners = [];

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

export function getStatus() {
  return { isReady, hasQr: !!qrCodeData, isPaused };
}

export function pauseClient() {
  if (!client) return;
  isPaused = true;
  isReady = false;
  qrCodeData = null;
  readyAt = null;
  processedIds.clear();
  welcomedUsers.clear();
  conversationState.clear();
  client.destroy();
  client = null;
  pausedListeners.forEach(cb => cb());
}

export function resumeClient() {
  if (client) return;
  isPaused = false;
  startClient();
}

export function startClient() {
  if (client) return;

  client = new Client({
    authStrategy: new LocalAuth({ clientId: "burgeros" }),
    puppeteer: {
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-accelerated-2d-canvas",
        "--no-first-run",
        "--no-zygote",
        "--single-process",
        "--disable-gpu",
      ],
    },
  });

  client.on("qr", (qr) => {
    qrCodeData = qr;
    qrListeners.forEach(cb => cb(qr));
  });

  client.on("ready", () => {
    isReady = true;
    qrCodeData = null;
    readyAt = Date.now();
    readyListeners.forEach(cb => cb());
  });

  client.on("message", async (message) => {
    if (message.fromMe) return;
    if (message.from.includes("status@broadcast")) return;
    if (message.from.includes("group")) return;
    if (readyAt && message.timestamp * 1000 < readyAt - 3000) return;
    if (processedIds.has(message.id._serialized)) return;
    processedIds.add(message.id._serialized);
    if (processedIds.size > 10000) processedIds.clear();

    const senderNumber = message.from.replace("@c.us", "");
    const text = message.body.trim();
    if (!text) return;

    const state = conversationState.get(senderNumber) || { step: "items", items: null, client: null, address: null };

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

    if (state.step === "mods") {
      const noWords = /^(no|todo bien|así está bien|así|nada|no gracias|ok|okay|dale|listo|si así)$/i;
      if (noWords.test(text.trim())) {
        const order = createFinalOrder(state, senderNumber, text);
        const saved = createOrder(order);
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

      const order = createFinalOrder(state, senderNumber, text);
      const saved = createOrder(order);
      newOrderListeners.forEach(cb => cb(saved));
      conversationState.delete(senderNumber);
      await message.reply(generateConfirmation(order));
      return;
    }

    const rawItems = extractItems(text);
    const rawName = extractCustomerName(text);
    const rawAddress = extractAddress(text);

    const hasItems = rawItems.length > 0;
    const hasName = rawName !== "Cliente WhatsApp";
    const hasAddress = rawAddress !== "Sin dirección";

    const name = hasName ? rawName : state.client;
    const address = hasAddress ? rawAddress : state.address;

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

      const saved = createOrder(order);
      newOrderListeners.forEach(cb => cb(saved));
      conversationState.delete(senderNumber);

      await message.reply(generateConfirmation(order));
      return;
    }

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

    if (hasItems && !name) {
      conversationState.set(senderNumber, { step: "name", items: rawItems, client: null, address });
      await message.reply("¿Cuál es tu nombre?");
      return;
    }

    if (hasItems && name && !address) {
      conversationState.set(senderNumber, { step: "address", items: rawItems, client: name, address: null });
      await message.reply("¿Cuál es tu dirección de entrega?");
      return;
    }

    conversationState.set(senderNumber, { step: null, items: rawItems || state.items, client: name, address });
    const missing = [];
    if (!name) missing.push("nombre");
    if (!address) missing.push("dirección");
    await message.reply(`Falta: ${missing.join(", ")}. Por favor completa la información.`);
  });

  client.on("disconnected", () => {
    isReady = false;
    qrCodeData = null;
    readyAt = null;
  });

  client.on("auth_failure", (msg) => {
    console.error("WhatsApp auth failure:", msg);
  });

  client.initialize().catch(err => {
    console.error("WhatsApp client initialization failed:", err.message);
  });

  return client;
}

export async function sendMessage(to, message) {
  if (!client || !isReady) throw new Error("WhatsApp no conectado");
  const chatId = `${to}@c.us`;
  await client.sendMessage(chatId, message);
}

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
