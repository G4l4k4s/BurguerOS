import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { startClient, onQr, onReady, onNewOrder, onPaused, getStatus, sendMessage, pauseClient, resumeClient } from "./whatsapp.js";
import * as store from "./store.js";
import * as inventory from "./inventory.js";

const PORT = 3001;
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] },
});

app.use(cors());
app.use(express.json());

/* ── Root ── */

app.get("/", (_req, res) => {
  res.json({
    name: "BurgerOS API",
    status: "running",
    whatsapp: getStatus(),
    frontend: "http://localhost:5173",
  });
});

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, whatsapp: getStatus() });
});

/* ── REST API ── */

app.get("/api/orders", (_req, res) => {
  res.json(store.getAllOrders());
});

app.post("/api/orders", (req, res) => {
  const order = store.createOrder(req.body);
  io.emit("order:new", order);
  res.json(order);
});

app.get("/api/orders/:id", (req, res) => {
  const order = store.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
  res.json(order);
});

const STATUS_LABELS = {
  preparing: "🔥 *PREPARADO*",
  ready: "✅ *LISTO PARA ENTREGAR*",
  delivered: "🎉 *ENTREGADO*",
};

const STATUS_DESCRIPTIONS = {
  preparing: "Tu pedido está siendo preparado. En unos minutos estará listo.",
  ready: "Tu pedido está listo. Puedes pasar a recogerlo o enviar el domiciliario.",
  delivered: "Tu pedido ha sido entregado. ¡Gracias por tu compra!",
};

app.put("/api/orders/:id", async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: "Status requerido" });

  const updated = store.updateOrder(req.params.id, { status });
  if (!updated) return res.status(404).json({ error: "Pedido no encontrado" });

  io.emit("order:updated", updated);

  if (updated.senderNumber && STATUS_LABELS[status]) {
    const orderId = updated.id.slice(0, 6);
    const itemsList = updated.items
      .map(i => {
        let line = `  • ${i.quantity}x ${i.product}`;
        if (i.modifications) line += ` (${i.modifications})`;
        line += ` — $${(i.unitPrice * i.quantity).toLocaleString("es-CO")}`;
        return line;
      })
      .join("\n");
    const total = updated.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

    const msg =
      `🍔 *BurgerOS — Pedido #${orderId}*\n\n` +
      `👤 ${updated.client}\n` +
      `📍 ${updated.address}\n\n` +
      `${STATUS_LABELS[status]}\n` +
      `${STATUS_DESCRIPTIONS[status]}\n\n` +
      `📋 *Productos:*\n${itemsList}\n\n` +
      `💰 *Total:* $${total.toLocaleString("es-CO")}`;

    sendMessage(updated.senderNumber, msg).catch(err => {
      console.error("Error enviando notificación WhatsApp:", err.message);
    });
  }

  res.json(updated);
});

app.delete("/api/orders/:id", (req, res) => {
  const result = store.deleteOrder(req.params.id);
  io.emit("order:deleted", req.params.id);
  res.json(result);
});

app.get("/api/whatsapp/status", (_req, res) => {
  res.json(getStatus());
});

app.post("/api/whatsapp/pause", (_req, res) => {
  pauseClient();
  io.emit("whatsapp:status", getStatus());
  res.json({ ok: true });
});

app.post("/api/whatsapp/resume", (_req, res) => {
  resumeClient();
  io.emit("whatsapp:status", getStatus());
  res.json({ ok: true });
});

app.get("/api/whatsapp/qr", async (_req, res) => {
  const status = getStatus();
  if (status.isReady) return res.json({ qr: null, ready: true });
  if (!status.hasQr) return res.json({ qr: null, ready: false, message: "Esperando QR..." });

  try {
    const qrDataUrl = await QRCode.toDataURL(status.qr);
    res.json({ qr: qrDataUrl, ready: false });
  } catch {
    res.json({ qr: null, ready: false, message: "Error generando QR" });
  }
});

/* ── Inventory ── */

app.get("/api/inventory/ingredients", (_req, res) => {
  res.json(inventory.getIngredients());
});

app.post("/api/inventory/ingredients", (req, res) => {
  const result = inventory.addIngredient(req.body);
  if (!result) return res.status(400).json({ error: "El ingrediente ya existe" });
  res.json(result);
});

app.put("/api/inventory/ingredients/:id", (req, res) => {
  const result = inventory.updateIngredient(req.params.id, req.body);
  if (!result) return res.status(404).json({ error: "Ingrediente no encontrado" });
  res.json(result);
});

app.delete("/api/inventory/ingredients/:id", (req, res) => {
  if (!inventory.deleteIngredient(req.params.id)) {
    return res.status(404).json({ error: "Ingrediente no encontrado" });
  }
  res.json({ ok: true });
});

app.get("/api/inventory/recipes", (_req, res) => {
  res.json(inventory.getRecipes());
});

app.put("/api/inventory/recipes/:product", (req, res) => {
  const result = inventory.setRecipe(req.params.product, req.body.ingredients || []);
  res.json(result);
});

app.post("/api/inventory/project", (req, res) => {
  const { orders } = req.body;
  if (!orders || !Array.isArray(orders)) {
    return res.status(400).json({ error: "orders debe ser un array" });
  }
  res.json(inventory.project(orders));
});

/* ── Socket.io ── */

io.on("connection", (socket) => {
  socket.emit("orders:initial", store.getAllOrders());
  socket.emit("whatsapp:status", getStatus());
});

/* ── WhatsApp events ── */

onReady(() => {
  io.emit("whatsapp:status", { isReady: true, hasQr: false });
});

onQr(async (qr) => {
  try {
    const dataUrl = await QRCode.toDataURL(qr);
    io.emit("whatsapp:qr", dataUrl);
  } catch {
    io.emit("whatsapp:qr", qr);
  }
  io.emit("whatsapp:status", { isReady: false, hasQr: true });
});

onNewOrder((order) => {
  io.emit("order:new", order);
});

onPaused(() => {
  io.emit("whatsapp:status", { isReady: false, hasQr: false, isPaused: true });
});

/* ── Start ── */

httpServer.listen(PORT, () => {
  console.log(`🚀 BurgerOS server running on http://localhost:${PORT}`);
  startClient();
});
