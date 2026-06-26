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
  const [orders, setOrders] = useState([]);
  const [items, setItems] = useState([]);
  const [client, setClient] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [activeTab, setActiveTab] = useState("nuevo");
  const [errors, setErrors] = useState({});
  const [backendOnline, setBackendOnline] = useState(false);
  const [notification, setNotification] = useState(null);

  const syncOrders = useCallback((fn) => {
    setOrders(prev => {
      const next = fn(prev);
      saveOrders(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const socket = connectSocket();

    socket.on("connect", () => {
      setBackendOnline(true);
    });

    socket.on("disconnect", () => {
      setBackendOnline(false);
    });

    socket.on("orders:initial", (serverOrders) => {
      if (serverOrders && serverOrders.length > 0) {
        setOrders(serverOrders);
        saveOrders(serverOrders);
      } else {
        const local = loadOrders();
        setOrders(local);
      }
    });

    socket.on("order:new", (order) => {
      setOrders(prev => {
        const exists = prev.some(o => o.id === order.id);
        if (exists) return prev;
        const next = [...prev, order];
        saveOrders(next);
        return next;
      });
      setNotification({
        message: `Nuevo pedido vía WhatsApp: ${order.client}`,
        amount: formatCurrency(order.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0)),
        source: order.source,
      });
    });

    socket.on("order:updated", (updated) => {
      setOrders(prev => {
        const next = prev.map(o => o.id === updated.id ? updated : o);
        saveOrders(next);
        return next;
      });
    });

    socket.on("order:deleted", (id) => {
      setOrders(prev => {
        const next = prev.filter(o => o.id !== id);
        saveOrders(next);
        return next;
      });
    });

    socket.on("connect_error", () => {
      const local = loadOrders();
      setOrders(local);
    });

    return () => {
      disconnectSocket();
    };
  }, []);

  const handleAddItem = useCallback((item) => {
    setItems(prev => [...prev, item]);
  }, []);

  const clearFieldError = useCallback((field) => {
    setErrors(prev => ({ ...prev, [field]: undefined }));
  }, []);

  const handleRemoveItem = useCallback((itemId) => {
    setItems(prev => prev.filter(i => i.id !== itemId));
  }, []);

  const handleUpdateItem = useCallback((itemId, updated) => {
    setItems(prev => prev.map(i => i.id === itemId ? updated : i));
  }, []);

  const handleClearItems = useCallback(() => {
    setItems([]);
  }, []);

  const handleCreateOrder = useCallback(async () => {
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

    const raw = phone.trim().replace(/\D/g, "");
    const senderNumber = raw.length >= 10 ? (raw.startsWith("57") ? raw : "57" + raw.replace(/^0+/, "")) : undefined;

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

    syncOrders(prev => [...prev, order]);
    if (backendOnline) {
      api.createOrder(order).catch(() => {});
    }
    setItems([]);
    setClient("");
    setAddress("");
    setPhone("");
    setErrors({});
    setActiveTab("historial");
  }, [client, address, phone, items, syncOrders, backendOnline]);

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
        // fallback to local mode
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

  const handleDelete = useCallback(async (orderId) => {
    if (!confirm("¿Eliminar este pedido?")) return;
    if (backendOnline) {
      try {
        const result = await api.deleteOrder(orderId);
        setOrders(result);
        saveOrders(result);
        return;
      } catch {
        // fallback to local mode
      }
    }
    setOrders(prev => {
      const next = prev.filter(o => o.id !== orderId);
      saveOrders(next);
      return next;
    });
  }, [backendOnline]);

  const pendingCount = orders.filter(o => o.status !== "delivered").length;
  const whatsappCount = orders.filter(o => o.source === "whatsapp" && o.status === "pending").length;
  const notificationTimeout = useRef(null);

  useEffect(() => {
    if (notification) {
      if (notificationTimeout.current) clearTimeout(notificationTimeout.current);
      notificationTimeout.current = setTimeout(() => setNotification(null), 5000);
    }
    return () => {
      if (notificationTimeout.current) clearTimeout(notificationTimeout.current);
    };
  }, [notification]);

  return (
    <div className="app">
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

      <main className="app-main">
        {activeTab === "nuevo" && (
          <>
            <OrderForm
              client={client}
              address={address}
              phone={phone}
              errors={errors}
              onClientChange={(v) => { setClient(v); clearFieldError("client"); }}
              onAddressChange={(v) => { setAddress(v); clearFieldError("address"); }}
              onPhoneChange={(v) => { setPhone(v); clearFieldError("phone"); }}
              onAddItem={handleAddItem}
              onClearItems={handleClearItems}
              items={items}
            />

            {items.length > 0 && (
              <CurrentOrder
                items={items}
                client={client}
                address={address}
                phone={phone}
                onSubmit={handleCreateOrder}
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
          />
        )}
      </main>
    </div>
  );
}

export default App;
