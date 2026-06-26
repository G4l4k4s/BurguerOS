import { useState } from "react";
import { formatCurrency } from "../../utils/helpers";

const PRODUCTS = [
  { name: "Pulled Pork", price: 12000 },
  { name: "Chicharrón", price: 12000 },
  { name: "Vegetariana", price: 12000 },
];

export default function OrderForm({
  client, address, phone, errors,
  onClientChange, onAddressChange, onPhoneChange,
  onAddItem, onClearItems, items
}) {
  const [product, setProduct] = useState(PRODUCTS[0].name);
  const [quantity, setQuantity] = useState(1);
  const [modifications, setModifications] = useState("");
  const [localErrors, setLocalErrors] = useState({});

  const handleAddItem = () => {
    const errs = {};
    if (quantity < 1) errs.quantity = "La cantidad debe ser al menos 1";
    setLocalErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const selected = PRODUCTS.find(p => p.name === product);
    onAddItem({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 9),
      product,
      quantity,
      modifications,
      unitPrice: selected.price,
    });

    if (!Object.keys(errs).length) {
      setQuantity(1);
      setModifications("");
    }
  };

  const totalItems = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity, 0
  );

  return (
    <div className="card">
      <div className="card-header">
        <h2>Nuevo Pedido</h2>
      </div>

      <div className="form-grid">
        <div className="field">
          <label>Cliente</label>
          <input
            placeholder="Nombre del cliente"
            value={client}
            onChange={e => onClientChange(e.target.value)}
          />
          {(errors.client || localErrors.client) && (
            <span className="error">{errors.client || localErrors.client}</span>
          )}
        </div>

        <div className="field">
          <label>Dirección</label>
          <input
            placeholder="Dirección de entrega"
            value={address}
            onChange={e => onAddressChange(e.target.value)}
          />
          {(errors.address || localErrors.address) && (
            <span className="error">{errors.address || localErrors.address}</span>
          )}
        </div>

        <div className="field">
          <label>Producto</label>
          <select value={product} onChange={e => setProduct(e.target.value)}>
            {PRODUCTS.map(p => (
              <option key={p.name} value={p.name}>
                {p.name} — {formatCurrency(p.price)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Cantidad</label>
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={e => setQuantity(Math.max(1, Number(e.target.value)))}
          />
          {localErrors.quantity && (
            <span className="error">{localErrors.quantity}</span>
          )}
        </div>

        <div className="field">
          <label>Teléfono (opcional)</label>
          <input
            placeholder="Ej: 3027132510"
            value={phone}
            onChange={e => onPhoneChange(e.target.value)}
          />
          {errors.phone && <span className="error">{errors.phone}</span>}
        </div>

        <div className="field field-wide">
          <label>Modificaciones</label>
          <input
            placeholder="Ej: sin cebolla, extra queso"
            value={modifications}
            onChange={e => setModifications(e.target.value)}
          />
        </div>
      </div>

      <button className="btn btn-secondary" onClick={handleAddItem}>
        + Agregar Producto
      </button>

      {items.length > 0 && (
        <div className="current-total">
          <strong>Total actual: {formatCurrency(totalItems)}</strong>
          <button className="btn btn-outline btn-sm" onClick={onClearItems}>
            Limpiar
          </button>
        </div>
      )}
    </div>
  );
}
