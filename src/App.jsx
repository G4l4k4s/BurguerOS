// Componente principal de la aplicación (orquestador global)
// Maneja: estado de pedidos, items del formulario, conexión Socket.io,
// CRUD de pedidos, notificaciones y navegación por pestañas

import { useState, useEffect, useCallback, useRef } from "react";
import { loadOrders, saveOrders } from "./services/storage";
import * as api from "./services/api";
import { connectSocket, disconnectSocket } from "./services/socket";
import { generateId, formatCurrency } from "./utils/helpers";
import OrderForm from "./components/orders/OrderForm";
import CurrentOrder from "./components/orders/CurrentOrder";
import OrderHistory from "./components/orders/OrderHistory";
import LiveOrders from "./components/orders/LiveOrders";
import InventoryPage from "./components/inventory/InventoryPage";
import WhatsAppStatus from "./components/whatsapp/WhatsAppStatus";
import "./App.css";

function App() {
  // ─── Estados globales ──────────────────────────────────────────────
  const [orders, setOrders] = useState([]);          // Todos los pedidos
  const [items, setItems] = useState([]);             // Items del formulario activo
  const [client, setClient] = useState("");           // Nombre del cliente en el form
  const [address, setAddress] = useState("");         // Dirección en el form
  const [phone, setPhone] = useState("");             // Teléfono en el form
  const [activeTab, setActiveTab] = useState("nuevo");// Pestaña activa
  const [errors, setErrors] = useState({});           // Errores de validación
  const [backendOnline, setBackendOnline] = useState(false); // Estado del servidor
  const [notification, setNotification] = useState(null);     // Notificación toast
  const [editingOrder, setEditingOrder] = useState(null);     // Pedido en edición (null = modo creación)

  // Wrapper que actualiza orders y persiste en localStorage automáticamente
  const syncOrders = useCallback((fn) => {
    setOrders(prev => {
      const next = fn(prev);
      saveOrders(next);
      return next;
    });
  }, []);

  // ─── Efecto: conexión Socket.io y eventos en tiempo real ──────────
  useEffect(() => {
    const socket = connectSocket();

    // Servidor conectado → modo online
    socket.on("connect", () => {
      setBackendOnline(true);
    });

    // Servidor desconectado → modo offline
    socket.on("disconnect", () => {
      setBackendOnline(false);
    });

    // Al conectar, el servidor envía la lista completa de pedidos
    // Si no hay pedidos en servidor, se cargan desde localStorage
    socket.on("orders:initial", (serverOrders) => {
      if (serverOrders && serverOrders.length > 0) {
        setOrders(serverOrders);
        saveOrders(serverOrders);
      } else {
        const local = loadOrders();
        setOrders(local);
      }
    });

    // Llega un pedido nuevo (normalmente desde WhatsApp)
    socket.on("order:new", (order) => {
      setOrders(prev => {
        const exists = prev.some(o => o.id === order.id);
        if (exists) return prev;
        const next = [...prev, order];
        saveOrders(next);
        return next;
      });
      // Muestra notificación toast
      setNotification({
        message: `Nuevo pedido vía WhatsApp: ${order.client}`,
        amount: formatCurrency(order.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0)),
        source: order.source,
      });
    });

    // Un pedido fue actualizado (cambio de estado)
    socket.on("order:updated", (updated) => {
      setOrders(prev => {
        const next = prev.map(o => o.id === updated.id ? updated : o);
        saveOrders(next);
        return next;
      });
    });

    // Un pedido fue eliminado
    socket.on("order:deleted", (id) => {
      setOrders(prev => {
        const next = prev.filter(o => o.id !== id);
        saveOrders(next);
        return next;
      });
    });

    // Error de conexión → cargar datos locales
    socket.on("connect_error", () => {
      const local = loadOrders();
      setOrders(local);
    });

    // Cleanup al desmontar
    return () => {
      disconnectSocket();
    };
  }, []);

  // ─── Handlers del formulario de pedido ────────────────────────────

  /** Agrega un item al pedido actual */
  const handleAddItem = useCallback((item) => {
    setItems(prev => [...prev, item]);
  }, []);

  /** Limpia el error de un campo específico cuando el usuario empieza a escribir */
  const clearFieldError = useCallback((field) => {
    setErrors(prev => ({ ...prev, [field]: undefined }));
  }, []);

  /** Elimina un item del pedido actual por su ID */
  const handleRemoveItem = useCallback((itemId) => {
    setItems(prev => prev.filter(i => i.id !== itemId));
  }, []);

  /** Actualiza un item existente (cantidad, modificaciones) */
  const handleUpdateItem = useCallback((itemId, updated) => {
    setItems(prev => prev.map(i => i.id === itemId ? updated : i));
  }, []);

  /** Limpia todos los items del pedido actual */
  const handleClearItems = useCallback(() => {
    setItems([]);
  }, []);

  /** Prepara el formulario para editar un pedido existente */
  const handleStartEdit = useCallback((order) => {
    setEditingOrder(order);
    setClient(order.client);
    setAddress(order.address);
    setPhone(order.senderNumber || "");
    setItems(order.items);
    setErrors({});
    setActiveTab("nuevo");
  }, []);

  /** Cancela la edición y limpia el formulario */
  const handleCancelEdit = useCallback(() => {
    setEditingOrder(null);
    setClient("");
    setAddress("");
    setPhone("");
    setItems([]);
    setErrors({});
  }, []);

  /** Crea un pedido nuevo o actualiza uno existente si editingOrder está activo */
  const handleCreateOrder = useCallback(async () => {
    // Validaciones
    if (!client.trim() || !address.trim()) {
      setErrors({
        client: !client.trim() ? "El cliente es obligatorio" : undefined,
        address: !address.trim() ? "La dirección es obligatoria" : undefined,
      });
      return;
    }
    if (items.length === 0) {
      alert("Agregue al menos un producto");
      return;
    }

    // Normalizar número de teléfono: formato internacional 57...
    const raw = phone.trim().replace(/\D/g, "");
    const senderNumber = raw.length >= 10 ? (raw.startsWith("57") ? raw : "57" + raw.replace(/^0+/, "")) : undefined;

    if (editingOrder) {
      // ─── Actualizar pedido existente ──────────────────────────
      const updated = {
        ...editingOrder,
        client: client.trim(),
        address: address.trim(),
        items: [...items],
        senderNumber,
      };

      setOrders(prev => {
        const next = prev.map(o => o.id === editingOrder.id ? updated : o);
        saveOrders(next);
        return next;
      });

      if (backendOnline) {
        api.updateOrder(editingOrder.id, {
          client: client.trim(),
          address: address.trim(),
          items: [...items],
          senderNumber,
        }).catch(() => {});
      }

      setEditingOrder(null);
      setItems([]);
      setClient("");
      setAddress("");
      setPhone("");
      setErrors({});
      setActiveTab("activos");
      return;
    }

    // ─── Crear pedido nuevo ─────────────────────────────────────
    const order = {
      id: generateId(),
      client: client.trim(),
      address: address.trim(),
      items: [...items],
      status: "pending",
      source: "local",
      senderNumber,
      createdAt: Date.now(),
    };

    // Guardar localmente y enviar al servidor si está online
    syncOrders(prev => [...prev, order]);
    if (backendOnline) {
      api.createOrder(order).catch(() => {});
    }

    // Limpiar formulario y redirigir a historial
    setItems([]);
    setClient("");
    setAddress("");
    setPhone("");
    setErrors({});
    setActiveTab("historial");
  }, [client, address, phone, items, editingOrder, syncOrders, backendOnline]);

  /** Actualiza el estado de un pedido (pending → preparing → ready → delivered) */
  const handleUpdateStatus = useCallback(async (orderId, status) => {
    if (backendOnline) {
      try {
        const updated = await api.updateOrderStatus(orderId, status);
        setOrders(prev => {
          const next = prev.map(o => o.id === updated.id ? updated : o);
          saveOrders(next);
          return next;
        });
        return;
      } catch {
        // Si falla la comunicación, se actualiza solo localmente
      }
    }
    setOrders(prev => {
      const next = prev.map(o =>
        o.id === orderId ? { ...o, status } : o
      );
      saveOrders(next);
      return next;
    });
  }, [backendOnline]);

  /** Avanza todos los pedidos pendientes a preparación de una sola vez */
  const handleBatchToPreparing = useCallback(() => {
    const pendingIds = orders.filter(o => o.status === "pending").map(o => o.id);
    if (pendingIds.length === 0) return;

    setOrders(prev => {
      const next = prev.map(o =>
        pendingIds.includes(o.id) ? { ...o, status: "preparing" } : o
      );
      saveOrders(next);
      return next;
    });

    if (backendOnline) {
      pendingIds.forEach(id => {
        api.updateOrderStatus(id, "preparing").catch(() => {});
      });
    }
  }, [orders, backendOnline]);

  /** Elimina un pedido con confirmación previa */
  const handleDelete = useCallback(async (orderId) => {
    if (!confirm("¿Eliminar este pedido?")) return;
    if (backendOnline) {
      try {
        const result = await api.deleteOrder(orderId);
        setOrders(result);
        saveOrders(result);
        return;
      } catch {
        // Fallback local si el servidor no responde
      }
    }
    setOrders(prev => {
      const next = prev.filter(o => o.id !== orderId);
      saveOrders(next);
      return next;
    });
  }, [backendOnline]);

  // ─── Cálculos para badges y notificaciones ────────────────────────

  // Cantidad de pedidos activos (no entregados) para el badge
  const pendingCount = orders.filter(o => o.status !== "delivered").length;
  // Cantidad de pedidos WhatsApp pendientes para badge del historial
  const whatsappCount = orders.filter(o => o.source === "whatsapp" && o.status === "pending").length;
  const notificationTimeout = useRef(null);

  // Auto-dismiss de notificación después de 5 segundos
  useEffect(() => {
    if (notification) {
      if (notificationTimeout.current) clearTimeout(notificationTimeout.current);
      notificationTimeout.current = setTimeout(() => setNotification(null), 5000);
    }
    return () => {
      if (notificationTimeout.current) clearTimeout(notificationTimeout.current);
    };
  }, [notification]);

  // ─── Render ───────────────────────────────────────────────────────
  return (
    <div className="app">
      {/* Notificación toast (pedidos nuevos WhatsApp o locales) */}
      {notification && (
        <div className={`notification ${notification.source === "whatsapp" ? "whatsapp" : ""}`}>
          <span className="notification-icon">
            {notification.source === "whatsapp" ? "💬" : "📋"}
          </span>
          <div className="notification-body">
            <strong>{notification.message}</strong>
            {notification.amount && <span>{notification.amount}</span>}
          </div>
          <button className="notification-close" onClick={() => setNotification(null)}>
            ✕
          </button>
        </div>
      )}

      {/* Header con logo, estado WhatsApp y navegación */}
      <header className="app-header">
        <div className="header-left">
          <h1>BurgerOS</h1>
          {!backendOnline && (
            <span className="offline-badge">Offline</span>
          )}
        </div>
        <div className="header-right">
          <WhatsAppStatus />
          <nav className="tabs">
            <button
              className={`tab ${activeTab === "nuevo" ? "active" : ""}`}
              onClick={() => setActiveTab("nuevo")}
            >
              Nuevo
            </button>
            <button
              className={`tab ${activeTab === "activos" ? "active" : ""}`}
              onClick={() => setActiveTab("activos")}
            >
              Activos
              {pendingCount > 0 && (
                <span className="tab-badge">{pendingCount}</span>
              )}
            </button>
            <button
              className={`tab ${activeTab === "inventario" ? "active" : ""}`}
              onClick={() => setActiveTab("inventario")}
            >
              Inventario
            </button>
            <button
              className={`tab ${activeTab === "historial" ? "active" : ""}`}
              onClick={() => setActiveTab("historial")}
            >
              Historial
              {whatsappCount > 0 && (
                <span className="tab-badge whatsapp">{whatsappCount}</span>
              )}
            </button>
          </nav>
        </div>
      </header>

      {/* Contenido principal según pestaña activa */}
      <main className="app-main">
        {activeTab === "nuevo" && (
          <>
            <OrderForm
              client={client}
              address={address}
              phone={phone}
              errors={errors}
              isEditing={!!editingOrder}
              onClientChange={(v) => { setClient(v); clearFieldError("client"); }}
              onAddressChange={(v) => { setAddress(v); clearFieldError("address"); }}
              onPhoneChange={(v) => { setPhone(v); clearFieldError("phone"); }}
              onAddItem={handleAddItem}
              onClearItems={handleClearItems}
              items={items}
            />

            {(items.length > 0 || editingOrder) && (
              <CurrentOrder
                items={items}
                client={client}
                address={address}
                phone={phone}
                isEditing={!!editingOrder}
                onSubmit={handleCreateOrder}
                onCancel={handleCancelEdit}
                onRemoveItem={handleRemoveItem}
                onUpdateItem={handleUpdateItem}
              />
            )}
          </>
        )}

        {activeTab === "activos" && (
          <LiveOrders
            orders={orders}
            onUpdateStatus={handleUpdateStatus}
            onDelete={handleDelete}
            onEdit={handleStartEdit}
            onBatchToPreparing={handleBatchToPreparing}
          />
        )}

        {activeTab === "inventario" && (
          <InventoryPage orders={orders} />
        )}

        {activeTab === "historial" && (
          <OrderHistory
            orders={orders}
            onUpdateStatus={handleUpdateStatus}
            onDelete={handleDelete}
            onEdit={handleStartEdit}
          />
        )}
      </main>
    </div>
  );
}

export default App;
