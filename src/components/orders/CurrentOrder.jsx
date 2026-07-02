// Resumen del pedido actual antes de crearlo
// Muestra los items agregados, permite editar cantidades/modificaciones, quitar items y confirmar

import { useState } from "react";
import { formatCurrency } from "../../utils/helpers";

export default function CurrentOrder({ items, client, address, phone, onSubmit, onCancel, onRemoveItem, onUpdateItem, isEditing }) {
  // Estado local para la edición inline de un item
  const [editingId, setEditingId] = useState(null);
  const [editQty, setEditQty] = useState(1);
  const [editMods, setEditMods] = useState("");

  if (items.length === 0 && !isEditing) return null;

  // Total consolidado de todos los items
  const total = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity, 0
  );

  /** Inicia la edición de un item */
  const startEdit = (item) => {
    setEditingId(item.id);
    setEditQty(item.quantity);
    setEditMods(item.modifications || "");
  };

  /** Guarda los cambios de la edición inline */
  const saveEdit = (item) => {
    if (editQty >= 1) {
      onUpdateItem(item.id, { ...item, quantity: editQty, modifications: editMods || undefined });
    }
    setEditingId(null);
  };

  return (
    <div className="card">
      <div className="card-header">
        <h2>{isEditing ? "Editando Pedido" : "Pedido Actual"}</h2>
        <span className="badge badge-info">{items.length} producto(s)</span>
      </div>

      {client && <p className="order-meta"><strong>Cliente:</strong> {client}</p>}
      {address && <p className="order-meta"><strong>Dirección:</strong> {address}</p>}
      {phone && <p className="order-meta"><strong>Teléfono:</strong> {phone}</p>}

      <div className="item-list">
        {items.map((item, i) => (
          <div key={item.id || i} className="item-row">
            <div className="item-info">
              <span className="item-name">{item.product}</span>

              {editingId === item.id ? (
                <div className="item-edit-qty">
                  <input
                    type="number"
                    min="1"
                    value={editQty}
                    onChange={e => setEditQty(Math.max(1, Number(e.target.value)))}
                    className="qty-input"
                  />
                </div>
              ) : (
                <>
                  <span className="item-qty">x{item.quantity}</span>
                  <span className="item-price">{formatCurrency(item.unitPrice * item.quantity)}</span>
                </>
              )}
            </div>

            {editingId === item.id ? (
              <div className="item-edit-mods">
                <input
                  placeholder="Ej: sin cebolla, extra queso"
                  value={editMods}
                  onChange={e => setEditMods(e.target.value)}
                  className="mods-input"
                />
                <div className="item-edit-actions">
                  <button className="btn btn-sm btn-primary" onClick={() => saveEdit(item)}>
                    ✓
                  </button>
                  <button className="btn btn-sm btn-outline" onClick={() => setEditingId(null)}>
                    ✕
                  </button>
                </div>
              </div>
            ) : (
              <>
                {item.modifications && (
                  <p className="item-mods">{item.modifications}</p>
                )}
                <div className="item-actions">
                  <button className="btn btn-sm btn-outline" onClick={() => startEdit(item)}>
                    Editar
                  </button>
                  <button className="btn btn-sm btn-danger-outline" onClick={() => onRemoveItem(item.id)}>
                    Quitar
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      <div className="order-footer">
        <strong className="total">{formatCurrency(total)}</strong>
        <div className="order-actions">
          {isEditing && (
            <button className="btn btn-sm btn-outline" onClick={onCancel}>
              Cancelar
            </button>
          )}
          <button className="btn btn-primary" onClick={onSubmit}>
            {isEditing ? "Guardar Cambios" : "Crear Pedido"}
          </button>
        </div>
      </div>
    </div>
  );
}
