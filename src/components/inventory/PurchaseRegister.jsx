import { useState, useEffect } from "react";
import * as api from "../../services/api";
import { formatCurrency } from "../../utils/helpers";

export default function PurchaseRegister() {
  const [purchases, setPurchases] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    supplier: "",
    receiptNumber: "",
    date: new Date().toISOString().slice(0, 10),
    items: [{ ingredientId: "", ingredientName: "", quantity: "", unitPrice: "" }],
    notes: "",
  });

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const [p, i] = await Promise.all([
        api.getPurchases(),
        api.getIngredients(),
      ]);
      setPurchases(p);
      setIngredients(i);
    } catch {
      console.warn("Error al cargar compras");
    }
  }

  function handleAddItem() {
    setForm(f => ({
      ...f,
      items: [...f.items, { ingredientId: "", ingredientName: "", quantity: "", unitPrice: "" }],
    }));
  }

  function handleRemoveItem(idx) {
    setForm(f => ({
      ...f,
      items: f.items.filter((_, i) => i !== idx),
    }));
  }

  function handleItemChange(idx, field, value) {
    setForm(f => {
      const items = [...f.items];
      items[idx] = { ...items[idx], [field]: value };

      // Auto-completar nombre del ingrediente al seleccionar ID
      if (field === "ingredientId") {
        const ing = ingredients.find(i => i.id === value);
        items[idx].ingredientName = ing ? ing.name : "";
      }

      return { ...f, items };
    });
  }

  const itemTotal = (item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    return qty * price;
  };

  const formTotal = form.items.reduce((s, i) => s + itemTotal(i), 0);

  const handleSubmit = async () => {
    const validItems = form.items.filter(i => i.ingredientId && Number(i.quantity) > 0);
    if (validItems.length === 0) {
      alert("Agrega al menos un ingrediente válido");
      return;
    }

    try {
      await api.createPurchase({
        supplier: form.supplier,
        receiptNumber: form.receiptNumber,
        date: form.date ? new Date(form.date).getTime() : Date.now(),
        items: validItems.map(i => ({
          ingredientId: i.ingredientId,
          ingredientName: i.ingredientName,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice),
        })),
        notes: form.notes,
      });
      setShowForm(false);
      setForm({
        supplier: "",
        receiptNumber: "",
        date: new Date().toISOString().slice(0, 10),
        items: [{ ingredientId: "", ingredientName: "", quantity: "", unitPrice: "" }],
        notes: "",
      });
      load();
    } catch {
      alert("Error al registrar compra");
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar este recibo? Se revertirá el stock de los ingredientes.")) return;
    try {
      await api.deletePurchase(id);
      load();
    } catch {
      alert("Error al eliminar");
    }
  };

  const formatDate = (ts) => {
    const d = new Date(ts);
    return d.toLocaleDateString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric" });
  };

  const availableIngredients = (currentIdx) => {
    const selectedIds = form.items
      .map((item, i) => i !== currentIdx ? item.ingredientId : null)
      .filter(id => id && typeof id === "string");
    return ingredients.filter(i => i.id && !selectedIds.includes(i.id));
  };

  if (showForm) {
    return (
      <div>
        <div className="inv-header">
          <span className="badge badge-info">Nuevo recibo de compra</span>
          <button className="btn btn-sm btn-outline" onClick={() => setShowForm(false)}>Cancelar</button>
        </div>

        <div className="inv-form purchase-form">
          <div className="purchase-form-row">
            <label>
              Proveedor
              <input placeholder="Nombre del proveedor" value={form.supplier} onChange={e => setForm(f => ({ ...f, supplier: e.target.value }))} />
            </label>
            <label>
              N° Factura
              <input placeholder="Número de factura" value={form.receiptNumber} onChange={e => setForm(f => ({ ...f, receiptNumber: e.target.value }))} />
            </label>
            <label>
              Fecha
              <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </label>
          </div>

          <h4 style={{ margin: "16px 0 8px" }}>Insumos</h4>
          <table className="inv-table">
            <thead>
              <tr>
                <th>Ingrediente</th>
                <th>Cantidad</th>
                <th>Precio unit.</th>
                <th>Total</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {form.items.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <select value={item.ingredientId} onChange={e => handleItemChange(idx, "ingredientId", e.target.value)}>
                      <option value="">-- Seleccionar --</option>
                      {availableIngredients(idx).map(ing => (
                        <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input type="number" min="0" step="any" placeholder="0" value={item.quantity}
                      onChange={e => handleItemChange(idx, "quantity", e.target.value)} className="stock-input" />
                  </td>
                  <td>
                    <input type="number" min="0" step="any" placeholder="0" value={item.unitPrice}
                      onChange={e => handleItemChange(idx, "unitPrice", e.target.value)} className="stock-input" />
                  </td>
                  <td className="inv-unit">{formatCurrency(itemTotal(item))}</td>
                  <td className="inv-actions">
                    <button className="btn btn-sm btn-danger-outline" onClick={() => handleRemoveItem(idx)} disabled={form.items.length === 1}>✕</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="inv-header" style={{ justifyContent: "flex-start", gap: 12 }}>
            <button className="btn btn-sm btn-outline" onClick={handleAddItem}>+ Agregar insumo</button>
          </div>

          <div className="inv-header">
            <span><strong>Total recibo:</strong> {formatCurrency(formTotal)}</span>
          </div>

          <div className="inv-header">
            <button className="btn btn-primary" onClick={handleSubmit}>Guardar recibo</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="inv-header">
        <span className="badge badge-info">{purchases.length} recibos</span>
        <button className="btn btn-sm btn-primary" onClick={() => setShowForm(true)}>+ Nueva compra</button>
      </div>

      {purchases.length === 0 ? (
        <p className="empty-table">No hay recibos registrados</p>
      ) : (
        <table className="inv-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Proveedor</th>
              <th>Factura</th>
              <th>Insumos</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {[...purchases].reverse().map(p => (
              <tr key={p.id}>
                <td>{formatDate(p.date)}</td>
                <td>{p.supplier || "—"}</td>
                <td>{p.receiptNumber || "—"}</td>
                <td>
                  {p.items.map(item => (
                    <div key={item.ingredientId} className="purchase-item-line">
                      {item.ingredientName} × {item.quantity} @ ${item.unitPrice?.toLocaleString("es-CO")}
                    </div>
                  ))}
                </td>
                <td><strong>{formatCurrency(p.totalCost)}</strong></td>
                <td className="inv-actions">
                  <button className="btn btn-sm btn-danger-outline" onClick={() => handleDelete(p.id)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
