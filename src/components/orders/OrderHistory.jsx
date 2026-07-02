// Historial completo de pedidos con filtros por estado y acciones (avanzar estado, eliminar)

import { useState } from "react";
import { formatCurrency, formatDate } from "../../utils/helpers";

// Etiquetas y clases CSS para cada estado de pedido
const STATUS_LABELS = {
  pending: "Pendiente",
  preparing: "Preparando",
  ready: "Listo",
  delivered: "Entregado",
};

const STATUS_CLASSES = {
  pending: "badge-warning",
  preparing: "badge-info",
  ready: "badge-success",
  delivered: "badge-default",
};

// Transiciones de estado disponibles desde cada estado
const NEXT_STATUS = {
  pending: "preparing",
  preparing: "ready",
  ready: "delivered",
};

// Opciones de filtro para la barra de filtros
const FILTERS = [
  { key: "all", label: "Todos" },
  { key: "pending", label: "Pendientes" },
  { key: "preparing", label: "Preparando" },
  { key: "ready", label: "Listos" },
  { key: "delivered", label: "Entregados" },
];

export default function OrderHistory({ orders, onUpdateStatus, onDelete, onEdit }) {
  const [filter, setFilter] = useState("all");

  // Filtra los pedidos según el estado seleccionado
  const filtered = filter === "all"
    ? orders
    : orders.filter(o => o.status === filter);

  if (orders.length === 0) {
    return (
      <div className="card">
        <h2>Historial de Pedidos</h2>
        <p className="empty-state">No hay pedidos registrados</p>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h2>Historial de Pedidos</h2>
        <span className="badge badge-default">{filtered.length} de {orders.length}</span>
      </div>

      {/* Barra de filtros por estado */}
      <div className="filter-bar">
        {FILTERS.map(f => (
          <button
            key={f.key}
            className={`filter-btn ${filter === f.key ? "active" : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="empty-state">No hay pedidos en este estado</p>
      ) : (
        filtered.map(order => {
          const orderTotal = order.items.reduce(
            (sum, item) => sum + item.unitPrice * item.quantity, 0
          );

          return (
            <div key={order.id} className={`order-card ${order.source === "whatsapp" ? "from-whatsapp" : ""}`}>
              {/* Cabecera: cliente, badges de estado/fuente/teléfono, fecha */}
              <div className="order-card-header">
                <div>
                  <strong>{order.client}</strong>
                  <span className={`badge ${STATUS_CLASSES[order.status]}`}>
                    {STATUS_LABELS[order.status]}
                  </span>
                  {order.source === "whatsapp" && (
                    <span className="badge badge-whatsapp">WhatsApp</span>
                  )}
                  {order.senderNumber && (
                    <span className="badge badge-phone">{order.senderNumber}</span>
                  )}
                </div>
                <span className="order-date">{formatDate(order.createdAt)}</span>
              </div>

              <p className="order-address">{order.address}</p>
              {/* Para pedidos WhatsApp, muestra el mensaje original como nota */}
              {order.notes && order.source === "whatsapp" && (
                <p className="order-notes">💬 {order.notes}</p>
              )}

              {/* Lista de items del pedido */}
              <div className="item-list">
                {order.items.map((item, i) => (
                  <div key={item.id || i} className="item-row">
                    <div className="item-info">
                      <span className="item-name">{item.product}</span>
                      <span className="item-qty">x{item.quantity}</span>
                      <span className="item-price">{formatCurrency(item.unitPrice * item.quantity)}</span>
                    </div>
                    {item.modifications && (
                      <p className="item-mods">{item.modifications}</p>
                    )}
                  </div>
                ))}
              </div>

              {/* Footer: total y botones de acción */}
              <div className="order-card-footer">
                <strong>{formatCurrency(orderTotal)}</strong>
                <div className="order-actions">
                  {onEdit && (
                    <button
                      className="btn btn-sm btn-outline"
                      onClick={() => onEdit(order)}
                    >
                      Editar
                    </button>
                  )}
                  {order.status !== "delivered" && (
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => onUpdateStatus(order.id, NEXT_STATUS[order.status])}
                    >
                      {STATUS_LABELS[NEXT_STATUS[order.status]]}
                    </button>
                  )}
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => onDelete(order.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
