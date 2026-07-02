import { useState, useEffect } from "react";
import * as api from "../../services/api";

const CATEGORIES = ["hamburguesa", "salsa", "preparacion", "acompanante", "bebida", "otro"];

export default function ProductList() {
  const [products, setProducts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", type: "final", salePrice: "", category: "" });

  useEffect(() => {
    load();
  }, []);

  function load() {
    api.getProducts().then(setProducts).catch(() => console.warn("Error al cargar productos"));
  }

  const handleAdd = async () => {
    if (!form.name.trim()) return;
    try {
      await api.createProduct({
        ...form,
        salePrice: form.type === "intermediate" ? null : (Number(form.salePrice) || 0),
      });
      setForm({ name: "", type: "final", salePrice: "", category: "" });
      setShowForm(false);
      load();
    } catch {
      alert("Error al crear producto");
    }
  };

  const handleUpdate = async (id, data) => {
    try {
      await api.updateProduct(id, data);
      load();
    } catch {
      alert("Error al actualizar");
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar este producto? También se eliminará su receta.")) return;
    try {
      await api.deleteProduct(id);
      load();
    } catch {
      alert("Error al eliminar");
    }
  };

  return (
    <div>
      <div className="inv-header">
        <span className="badge badge-info">{products.length} productos</span>
        <button className="btn btn-sm btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancelar" : "+ Producto"}
        </button>
      </div>

      {showForm && (
        <div className="inv-form">
          <input placeholder="Nombre" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
            <option value="final">Final (hamburguesa)</option>
            <option value="intermediate">Intermedio (preparación)</option>
          </select>
          {form.type !== "intermediate" && (
            <input type="number" min="0" placeholder="Precio de venta" value={form.salePrice}
              onChange={e => setForm(f => ({ ...f, salePrice: e.target.value }))} />
          )}
          <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}>
            <option value="">Sin categoría</option>
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <button className="btn btn-sm btn-primary" onClick={handleAdd}>Guardar</button>
        </div>
      )}

      <table className="inv-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Tipo</th>
            <th>Categoría</th>
            <th>Precio venta</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {products.length === 0 && (
            <tr><td colSpan="5" className="empty-table">No hay productos registrados</td></tr>
          )}
          {products.map(p => (
            <ProductRow key={p.id} product={p} onUpdate={handleUpdate} onDelete={handleDelete} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProductRow({ product, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [salePrice, setSalePrice] = useState(product.salePrice || "");

  const handleSave = () => {
    onUpdate(product.id, { salePrice: product.type === "intermediate" ? null : (Number(salePrice) || 0) });
    setEditing(false);
  };

  return (
    <tr>
      <td><strong>{product.name}</strong></td>
      <td>
        <span className={`badge ${product.type === "final" ? "badge-success" : "badge-warning"}`}>
          {product.type === "final" ? "Final" : "Intermedio"}
        </span>
      </td>
      <td className="inv-unit">{product.category || "—"}</td>
      <td>
        {editing ? (
          <div className="inv-edit-stock">
            <input type="number" min="0" value={salePrice} onChange={e => setSalePrice(e.target.value)} className="stock-input" />
            <button className="btn btn-sm btn-primary" onClick={handleSave}>✓</button>
            <button className="btn btn-sm btn-outline" onClick={() => { setSalePrice(product.salePrice || ""); setEditing(false); }}>✕</button>
          </div>
        ) : (
          product.type === "final" ? "$" + Number(product.salePrice || 0).toLocaleString("es-CO") : "—"
        )}
      </td>
      <td className="inv-actions">
        {product.type === "final" && (
          <button className="btn btn-sm btn-outline" onClick={() => setEditing(true)}>Precio</button>
        )}
        <button className="btn btn-sm btn-danger-outline" onClick={() => onDelete(product.id)}>✕</button>
      </td>
    </tr>
  );
}
