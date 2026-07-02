// Servidor Express + Socket.io con API REST para pedidos, inventario y WhatsApp
// Escucha en el puerto 3001 y emite eventos en tiempo real a los clientes

import { execSync } from "child_process";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { startClient, onQr, onReady, onNewOrder, onPaused, onInitializing, onInitializationError, getStatus, sendMessage, pauseClient, resumeClient, restartClient, setQrDataUrl } from "./whatsapp.js";
import * as store from "./store.js";
import * as inventory from "./inventory.js";
import * as purchases from "./purchases.js";
import * as products from "./products.js";
import { calculateCosting } from "./costing.js";

const PORT = 3001;
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST", "PUT", "DELETE"] },
});

app.use(cors());
app.use(express.json());

// ─── Rutas raíz ─────────────────────────────────────────────────────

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

// ─── API de pedidos ─────────────────────────────────────────────────

app.get("/api/orders", (_req, res) => {
  res.json(store.getAllOrders());
});

app.post("/api/orders", async (req, res) => {
  const order = await store.createOrder(req.body);
  io.emit("order:new", order);
  res.json(order);
});

app.get("/api/orders/:id", (req, res) => {
  const order = store.getOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: "Pedido no encontrado" });
  res.json(order);
});

// Textos de notificación para cada cambio de estado vía WhatsApp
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

// PUT /api/orders/:id — actualiza campos del pedido y envía notificación WhatsApp si cambia el estado
app.put("/api/orders/:id", async (req, res) => {
  const { status } = req.body;

  const updated = await store.updateOrder(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: "Pedido no encontrado" });

  io.emit("order:updated", updated);

  // Enviar notificación WhatsApp al cliente solo si cambió el estado a uno notificable
  if (status && updated.senderNumber && STATUS_LABELS[status]) {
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

app.delete("/api/orders/:id", async (req, res) => {
  const result = await store.deleteOrder(req.params.id);
  io.emit("order:deleted", req.params.id);
  res.json(result);
});

// ─── API de WhatsApp ────────────────────────────────────────────────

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

app.post("/api/whatsapp/restart", async (_req, res) => {
  await restartClient();
  io.emit("whatsapp:status", getStatus());
  res.json({ ok: true });
});

app.get("/api/whatsapp/qr", async (_req, res) => {
  const status = getStatus();
  if (status.isReady) return res.json({ qr: null, ready: true });
  if (!status.hasQr) return res.json({ qr: null, ready: false, message: "Esperando QR..." });

  // Usar caché si ya se generó antes
  if (status.qrDataUrl) return res.json({ qr: status.qrDataUrl, ready: false });

  try {
    const qrDataUrl = await QRCode.toDataURL(status.qr);
    res.json({ qr: qrDataUrl, ready: false });
  } catch {
    res.json({ qr: null, ready: false, message: "Error generando QR" });
  }
});

// ─── API de inventario ──────────────────────────────────────────────

app.get("/api/inventory/ingredients", (_req, res) => {
  res.json(inventory.getIngredients());
});

app.post("/api/inventory/ingredients", async (req, res) => {
  const result = await inventory.addIngredient(req.body);
  if (!result) return res.status(400).json({ error: "El ingrediente ya existe" });
  res.json(result);
});

app.put("/api/inventory/ingredients/:id", async (req, res) => {
  const result = await inventory.updateIngredient(req.params.id, req.body);
  if (!result) return res.status(404).json({ error: "Ingrediente no encontrado" });
  res.json(result);
});

app.delete("/api/inventory/ingredients/:id", async (req, res) => {
  if (!await inventory.deleteIngredient(req.params.id)) {
    return res.status(404).json({ error: "Ingrediente no encontrado" });
  }
  res.json({ ok: true });
});

app.get("/api/inventory/recipes", (_req, res) => {
  res.json(inventory.getRecipes());
});

app.put("/api/inventory/recipes/:product", async (req, res) => {
  const result = await inventory.setRecipe(req.params.product, req.body.ingredients || []);
  res.json(result);
});

app.post("/api/inventory/project", (req, res) => {
  const { orders } = req.body;
  if (!orders || !Array.isArray(orders)) {
    return res.status(400).json({ error: "orders debe ser un array" });
  }
  res.json(inventory.project(orders));
});

// ─── API de compras ──────────────────────────────────────────────────

app.get("/api/inventory/purchases", (_req, res) => {
  res.json(purchases.getPurchases());
});

app.post("/api/inventory/purchases", async (req, res) => {
  const result = await purchases.createPurchase(req.body);
  io.emit("purchase:new", result);
  res.json(result);
});

app.delete("/api/inventory/purchases/:id", async (req, res) => {
  if (!await purchases.deletePurchase(req.params.id)) {
    return res.status(404).json({ error: "Recibo no encontrado" });
  }
  io.emit("purchase:deleted", req.params.id);
  res.json({ ok: true });
});

// ─── API de costeo ───────────────────────────────────────────────────

app.get("/api/inventory/costing", (_req, res) => {
  res.json(calculateCosting());
});

// ─── API de productos ────────────────────────────────────────────────

app.get("/api/products", (_req, res) => {
  const { type } = _req.query;
  let list = products.getProducts();
  if (type) list = list.filter(p => p.type === type);
  res.json(list);
});

app.post("/api/products", (req, res) => {
  const result = products.addProduct(req.body);
  if (!result) return res.status(400).json({ error: "El producto ya existe" });
  res.json(result);
});

app.put("/api/products/:id", (req, res) => {
  const result = products.updateProduct(req.params.id, req.body);
  if (!result) return res.status(404).json({ error: "Producto no encontrado" });
  res.json(result);
});

app.delete("/api/products/:id", (req, res) => {
  if (!products.deleteProduct(req.params.id)) {
    return res.status(404).json({ error: "Producto no encontrado" });
  }
  res.json({ ok: true });
});

// ─── API de producción ────────────────────────────────────────────────

app.post("/api/inventory/produce", async (req, res) => {
  const { intermediateId } = req.body;
  const quantity = Number(req.body.quantity) || 0;
  if (!intermediateId || quantity <= 0) {
    return res.status(400).json({ error: "intermediateId y quantity requeridos" });
  }

  // Validar que el producto exista y sea intermedio
  const allProducts = products.getProducts();
  const prod = allProducts.find(p => p.id === intermediateId);
  if (!prod || prod.type !== "intermediate") {
    return res.status(400).json({ error: "Producto intermedio no encontrado" });
  }

  // Obtener su receta
  const recipes = inventory.getRecipes();
  const recipe = recipes.find(r => r.product === prod.name);
  if (!recipe || !recipe.ingredients || recipe.ingredients.length === 0) {
    return res.status(400).json({ error: "El producto no tiene receta" });
  }

  // Operación atómica: leer, validar, modificar y escribir ingredientes una sola vez
  const ings = inventory.getIngredients();

  // Validar que todos los insumos existan y tengan stock suficiente
  for (const item of recipe.ingredients) {
    if (item.type === "intermediate") continue;
    const ing = ings.find(i => i.id === item.id);
    if (!ing) {
      return res.status(400).json({ error: `Insumo "${item.id}" no encontrado en inventario` });
    }
    const needed = item.quantity * quantity;
    if (ing.stock < needed) {
      return res.status(400).json({
        error: `Stock insuficiente de "${ing.name}". Necesitas ${needed} ${ing.unit}, tienes ${ing.stock} ${ing.unit}.`,
      });
    }
  }

  // Consumir insumos y calcular costo del lote
  let batchCost = 0;
  for (const item of recipe.ingredients) {
    if (item.type === "intermediate") continue;
    const ing = ings.find(i => i.id === item.id);
    const needed = item.quantity * quantity;
    ing.stock = Math.max(0, ing.stock - needed);
    batchCost += (ing.avgCost || 0) * needed;
  }

  // Actualizar el producto intermedio en la misma escritura
  const prodIdx = ings.findIndex(i => i.id === intermediateId);
  let result = null;
  if (prodIdx !== -1) {
    const ing = ings[prodIdx];
    const newStock = ing.stock + quantity;
    const totalCost = (ing.stock * ing.avgCost) + batchCost;
    const avgCost = newStock > 0 ? Math.round(totalCost / newStock) : 0;
    ings[prodIdx] = {
      ...ing,
      stock: newStock,
      avgCost,
      lastPurchasePrice: quantity > 0 ? Math.round(batchCost / quantity) : 0,
    };
    result = ings[prodIdx];
  }

  // Escribir ingredientes una sola vez
  inventory.persistIngredients(ings);

  io.emit("production:new", { intermediateId, quantity, batchCost, product: prod.name });
  res.json({
    ok: true, product: prod.name, quantity, batchCost,
    avgCost: result ? result.avgCost : 0,
    stock: result ? result.stock : 0,
  });
});

// ─── Eventos Socket.io ──────────────────────────────────────────────

io.on("connection", (socket) => {
  // Al conectar un nuevo cliente, se le envía el estado actual completo
  socket.emit("orders:initial", store.getAllOrders());
  socket.emit("whatsapp:status", getStatus());
  const qr = getStatus().qrDataUrl;
  if (qr) socket.emit("whatsapp:qr", qr);
});

// ─── Manejadores de eventos de WhatsApp ─────────────────────────────

onInitializing(() => {
  io.emit("whatsapp:status", { isReady: false, hasQr: false, isPaused: false, isInitializing: true });
});

onReady(() => {
  io.emit("whatsapp:status", { isReady: true, hasQr: false, isInitializing: false });
});

onQr(async (qr) => {
  try {
    const dataUrl = await QRCode.toDataURL(qr);
    setQrDataUrl(dataUrl);
    io.emit("whatsapp:qr", dataUrl);
  } catch {
    io.emit("whatsapp:qr", qr);
  }
  io.emit("whatsapp:status", { isReady: false, hasQr: true, isInitializing: false });
});

onNewOrder((order) => {
  io.emit("order:new", order);
});

onPaused(() => {
  io.emit("whatsapp:status", { isReady: false, hasQr: false, isPaused: true });
});

onInitializationError((error) => {
  io.emit("whatsapp:status", { isReady: false, hasQr: false, isPaused: false, isInitializing: false, error });
});

// ─── Inicio del servidor ────────────────────────────────────────────

function startServer(port) {
  httpServer.listen(port)
    .on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.warn(`⚠️  Puerto ${port} en uso, intentando liberarlo...`);
        try {
          execSync(`lsof -ti :${port} | xargs kill -9 2>/dev/null`, { stdio: "ignore" });
        } catch {}
        setTimeout(() => {
          httpServer.listen(port)
            .on("error", (err2) => {
              console.error(`❌ No se pudo liberar el puerto ${port}:`, err2.message);
              process.exit(1);
            });
        }, 1000);
      } else {
        console.error("❌ Error al iniciar el servidor:", err.message);
        process.exit(1);
      }
    })
    .on("listening", () => {
      console.log(`🚀 BurgerOS server running on http://localhost:${port}`);
      startClient();
    });
}

startServer(PORT);
