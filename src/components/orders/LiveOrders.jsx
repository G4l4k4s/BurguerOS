import { useState, useEffect } from "react";
import { formatCurrency, formatDate } from "../../utils/helpers";

const STATUS_LABELS = {
  pending: "Pendiente",
  preparing: "Preparando",
  ready: "Listo",
  delivered: "Entregado",
};

const NEXT_STATUS = {
  pending: "preparing",
  preparing: "ready",
};

export default function LiveOrders({ orders, onUpdateStatus, onDelete }) {
  const active = orders.filter(
    o => o.status === "pending" || o.status === "preparing"
  );

  const pending = active.filter(o => o.status === "pending");
  const preparing = active.filter(o => o.status === "preparing");

  if (active.length === 0) {
    return (
      <div className="card">
        <h2>Pedidos Activos</h2>
        <p className="empty-state">
          No hay pedidos activos 🎉<br />
          <span className="empty-sub">Los pedidos nuevos aparecerán aquí automáticamente</span>
        </p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2>Pedidos Activos</h2>
        <span className="badge badge-warning">{pending.length} pendientes</span>
        <span className="badge badge-info">{preparing.length} preparando</span>
      </div>

      <div className="live-columns">
        <div className="live-col">
          <h3 className="live-col-title pending-title">
            Pendientes <span className="count">{pending.length}</span>
          </h3>
          <div className="live-col-body">
            {pending.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onUpdateStatus={onUpdateStatus}
                onDelete={onDelete}
              />
            ))}
          </div>
        </div>

        <div className="live-col">
          <h3 className="live-col-title preparing-title">
            Preparando <span className="count">{preparing.length}</span>
          </h3>
          <div className="live-col-body">
            {preparing.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onUpdateStatus={onUpdateStatus}
                onDelete={onDelete}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderCard({ order, onUpdateStatus }) {
  const total = order.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity, 0
  );

  const [timeStr, setTimeStr] = useState("");

  useEffect(() => {
    function update() {
      const elapsed = Math.floor((Date.now() - order.createdAt) / 1000 / 60);
      setTimeStr(
        elapsed < 1
          ? "Ahora"
          : elapsed < 60
            ? `Hace ${elapsed} min`
            : formatDate(order.createdAt)
      );
    }
    update();
    const id = setInterval(update, 30000);
    return () => clearInterval(id);
  }, [order.createdAt]);

  return (
    <div className={`live-card ${order.source === "whatsapp" ? "from-whatsapp" : ""}`}>
      <div className="live-card-header">
        <strong>{order.client}</strong>
        <span className="live-time">{timeStr}</span>
      </div>

      {order.source === "whatsapp" && (
        <span className="badge badge-whatsapp badge-sm">WhatsApp</span>
      )}
      {order.senderNumber && (
        <span className="badge badge-sm badge-phone">{order.senderNumber}</span>
      )}

      <p className="live-address">{order.address}</p>

      <div className="live-items">
        {order.items.map((item, i) => (
          <div key={item.id || i} className="live-item">
            <span>{item.product} x{item.quantity}</span>
            {item.modifications && (
              <span className="live-item-mods">{item.modifications}</span>
            )}
          </div>
        ))}
      </div>

      <div className="live-card-footer">
        <strong className="live-total">{formatCurrency(total)}</strong>
        {order.status !== "delivered" && NEXT_STATUS[order.status] && (
          <button
            className="btn btn-sm btn-primary"
            onClick={() => onUpdateStatus(order.id, NEXT_STATUS[order.status])}
          >
            {STATUS_LABELS[NEXT_STATUS[order.status]]}
          </button>
        )}
      </div>
    </div>
  );
}
