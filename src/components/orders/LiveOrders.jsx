// Tablero Kanban de pedidos activos (pendientes y preparando)
// Muestra dos columnas con tarjetas que se actualizan en tiempo real

import { useState, useEffect } from "react";
import { formatCurrency, formatDate } from "../../utils/helpers";

// Etiquetas en español para cada estado
const STATUS_LABELS = {
  pending: "Pendiente",
  preparing: "Preparando",
  ready: "Listo",
  delivered: "Entregado",
};

// Mapa de transición de estados (de qué estado a cuál se puede avanzar)
const NEXT_STATUS = {
  pending: "preparing",
  preparing: "ready",
};

export default function LiveOrders({ orders, onUpdateStatus, onDelete, onEdit, onBatchToPreparing }) {
  // Filtra solo los pedidos activos (pendientes o en preparación)
  const active = orders.filter(
    o => o.status === "pending" || o.status === "preparing"
  );

  const pending = active.filter(o => o.status === "pending");
  const preparing = active.filter(o => o.status === "preparing");

  const activeTotal = active.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0), 0
  );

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
        {pending.length > 1 && (
          <button
            className="btn btn-sm btn-primary"
            onClick={() => onBatchToPreparing()}
            style={{ marginLeft: "auto" }}
          >
            Preparar todos ({pending.length})
          </button>
        )}
      </div>

      <ProductionSummary orders={active} />

      <div className="live-columns">
        {/* Columna de pedidos pendientes */}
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
                  onEdit={onEdit}
                />
              ))}
          </div>
        </div>

        {/* Columna de pedidos en preparación */}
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
                  onEdit={onEdit}
                />
              ))}
          </div>
        </div>
      </div>

      <div className="active-total">
        <span>Total activos:</span>
        <strong>{formatCurrency(activeTotal)}</strong>
      </div>
    </div>
  );
}

/** Tarjeta individual de pedido activo con info del cliente, items, tiempo transcurrido y acción */
function OrderCard({ order, onUpdateStatus, onEdit }) {
  const total = order.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity, 0
  );

  // Tiempo transcurrido desde la creación, actualizado cada 30 segundos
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
        <div className="order-actions">
          {onEdit && (
            <button className="btn btn-sm btn-outline" onClick={() => onEdit(order)}>
              Editar
            </button>
          )}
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
    </div>
  );
}

/** Resumen de producción: total de cada producto en pedidos activos */
function ProductionSummary({ orders }) {
  const summary = {};
  for (const order of orders) {
    for (const item of order.items) {
      summary[item.product] = (summary[item.product] || 0) + item.quantity;
    }
  }

  const entries = Object.entries(summary);
  if (entries.length === 0) return null;

  const total = Object.values(summary).reduce((s, q) => s + q, 0);

  return (
    <div className="production-summary">
      <span className="prod-label">Producción</span>
      <div className="prod-items">
        {entries.map(([product, qty]) => (
          <span key={product} className="prod-item">
            {product}: <strong>{qty}</strong>
          </span>
        ))}
      </div>
      <span className="prod-total">Total: <strong>{total}</strong></span>
    </div>
  );
}
