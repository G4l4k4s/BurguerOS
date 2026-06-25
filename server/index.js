import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { startClient, onQr, onReady, onNewOrder, onPaused, getStatus, sendMessage, pauseClient, resumeClient } from "./whatsapp.js";
import * as store from "./store.js";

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

app.get("/api/orders/:id", (req, res) => {
  const order = store.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
  res.json(order);
});

const STATUS_NOTIFICATIONS = {
  preparing: "¡Tu pedido está siendo *preparado*! 🔥\n\nEn unos minutos estará listo.",
  ready: "¡Tu pedido está *listo* para entregar! ✅\n\nPuedes pasar a recogerlo o enviar el domiciliario.",
  delivered: "¡Tu pedido ha sido *entregado*! 🎉\n\nGracias por comprar en BurgerOS. ¡Vuelve pronto! 🍔",
};

app.put("/api/orders/:id", async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: "Status requerido" });

  const updated = store.updateOrder(req.params.id, { status });
  if (!updated) return res.status(404).json({ error: "Pedido no encontrado" });

  io.emit("order:updated", updated);

  if (updated.senderNumber && STATUS_NOTIFICATIONS[status]) {
    const total = updated.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    const msg =
      `🍔 *BurgerOS - Actualización de tu pedido*\n\n` +
      `👤 ${updated.client}\n` +
      STATUS_NOTIFICATIONS[status] + "\n\n" +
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
