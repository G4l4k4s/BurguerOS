import { useState, useEffect } from "react";
import * as api from "../../services/api";

const UNITS = ["unidades", "gramos", "litros", "mililitros", "kilogramos", "libras", "paquetes"];

export default function IngredientList() {
  const [ingredients, setIngredients] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", unit: "unidades", stock: 0 });

  useEffect(() => {
    api.getIngredients().then(setIngredients).catch(() => console.warn("Error al cargar ingredientes"));
  }, []);

  function load() {
    api.getIngredients().then(setIngredients).catch(() => console.warn("Error al cargar ingredientes"));
  }

  const handleAdd = async () => {
    if (!form.name.trim()) return;
    try {
      await api.addIngredient(form);
      setForm({ name: "", unit: "unidades", stock: 0 });
      setShowForm(false);
      load();
    } catch {
      alert("Error al crear ingrediente");
    }
  };

  const handleUpdate = async (id, data) => {
    try {
      await api.updateIngredient(id, data);
      load();
    } catch {
      alert("Error al actualizar");
    }
  };

  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar este ingrediente?")) return;
    try {
      await api.deleteIngredient(id);
      load();
    } catch {
      alert("Error al eliminar");
    }
  };

  const totalStock = ingredients.reduce((s, i) => s + Number(i.stock || 0), 0);

  return (
    <div>
      <div className="inv-header">
        <span className="badge badge-info">{ingredients.length} ingredientes</span>
        <span className="badge badge-default">{totalStock} total en stock</span>
        <button className="btn btn-sm btn-primary" onClick={() => setShowForm(!showForm)}>
          {showForm ? "Cancelar" : "+ Ingrediente"}
        </button>
      </div>

      {showForm && (
        <div className="inv-form">
          <input placeholder="Nombre" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
          <select value={form.unit} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}>
            {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
          </select>
          <input type="number" min="0" placeholder="Stock" value={form.stock} onChange={e => setForm(f => ({ ...f, stock: Number(e.target.value) }))} />
          <button className="btn btn-sm btn-primary" onClick={handleAdd}>Guardar</button>
        </div>
      )}

      <table className="inv-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Unidad</th>
            <th>Stock</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {ingredients.length === 0 && (
            <tr><td colSpan="4" className="empty-table">No hay ingredientes registrados</td></tr>
          )}
          {ingredients.map(ing => (
            <IngredientRow key={ing.id} ingredient={ing} onUpdate={handleUpdate} onDelete={handleDelete} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IngredientRow({ ingredient, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [stock, setStock] = useState(ingredient.stock);

  const handleSave = () => {
    onUpdate(ingredient.id, { stock: Number(stock) });
    setEditing(false);
  };

  return (
    <tr>
      <td><strong>{ingredient.name}</strong></td>
      <td className="inv-unit">{ingredient.unit}</td>
      <td>
        {editing ? (
          <div className="inv-edit-stock">
            <input type="number" min="0" value={stock} onChange={e => setStock(e.target.value)} className="stock-input" />
            <button className="btn btn-sm btn-primary" onClick={handleSave}>✓</button>
            <button className="btn btn-sm btn-outline" onClick={() => { setStock(ingredient.stock); setEditing(false); }}>✕</button>
          </div>
        ) : (
          <span className={Number(ingredient.stock) === 0 ? "stock-empty" : "stock-ok"}>{ingredient.stock}</span>
        )}
      </td>
      <td className="inv-actions">
        <button className="btn btn-sm btn-outline" onClick={() => setEditing(true)}>Stock</button>
        <button className="btn btn-sm btn-danger-outline" onClick={() => onDelete(ingredient.id)}>✕</button>
      </td>
    </tr>
  );
}
