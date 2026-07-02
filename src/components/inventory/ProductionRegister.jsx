import { useState, useEffect } from "react";
import * as api from "../../services/api";

function formatCurrency(value) {
  return value ? "$" + Number(value).toLocaleString("es-CO") : "$0";
}

export default function ProductionRegister() {
  const [intermediates, setIntermediates] = useState([]);
  const [ingredients, setIngredients] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [selected, setSelected] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [logs, setLogs] = useState([]);
  const [result, setResult] = useState(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const [intermediates, ingredients, recipes] = await Promise.all([
        api.getProducts("intermediate"),
        api.getIngredients(),
        api.getRecipes(),
      ]);
      setIntermediates(intermediates);
      setIngredients(ingredients);
      setRecipes(recipes);
    } catch {
      console.warn("Error al cargar datos");
    }
  }

  const selectedProduct = intermediates.find(p => p.id === selected);
  const recipe = selectedProduct ? recipes.find(r => r.product === selectedProduct.name) : null;

  const getIngredientName = (id) => {
    const ing = ingredients.find(i => i.id === id);
    return ing ? ing.name : id;
  };

  const getIngredientStock = (id) => {
    const ing = ingredients.find(i => i.id === id);
    return ing ? ing.stock : 0;
  };

  const getIngredientUnit = (id) => {
    const ing = ingredients.find(i => i.id === id);
    return ing ? ing.unit : "unidades";
  };

  const enoughStock = recipe ? recipe.ingredients.every(item => {
    if (item.type === "intermediate") return true;
    return getIngredientStock(item.id) >= item.quantity * quantity;
  }) : false;

  const handleProduce = async () => {
    if (!selected || quantity <= 0) return;
    try {
      const res = await api.produceProduct(selected, quantity);
      setResult(res);
      const entry = {
        id: Date.now(),
        product: selectedProduct.name,
        quantity,
        batchCost: res.batchCost,
        avgCost: res.avgCost,
        timestamp: new Date().toLocaleString("es-CO"),
      };
      setLogs(prev => [entry, ...prev]);
      load();
    } catch (err) {
      alert(err.message || "Error al producir");
    }
  };

  return (
    <div>
      <div className="inv-header">
        <h3 className="project-title">Producción de preparaciones</h3>
        {intermediates.length > 0 && (
          <span className="badge badge-info">{intermediates.length} preparaciones</span>
        )}
      </div>

      {intermediates.length === 0 ? (
        <p className="empty-table">
          No hay productos intermedios registrados. Crea uno en Productos primero.
        </p>
      ) : (
        <>
          {/* Selector de producto intermedio */}
          <div className="project-grid">
            <div className="project-item" style={{ flex: 2 }}>
              <label>Preparación</label>
              <select value={selected} onChange={e => { setSelected(e.target.value); setResult(null); }}>
                <option value="">-- Seleccionar --</option>
                {intermediates.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div className="project-item" style={{ flex: 1 }}>
              <label>Cantidad a producir</label>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={e => setQuantity(Math.max(1, Number(e.target.value)))}
                className="qty-input"
              />
            </div>
            <div className="project-item" style={{ flex: 0, alignSelf: "flex-end" }}>
              <button className="btn btn-primary" onClick={handleProduce} disabled={!selected || !recipe || !enoughStock}>
                Producir
              </button>
            </div>
          </div>

          {/* Receta y stock disponible */}
          {recipe && (
            <table className="inv-table" style={{ marginTop: 16 }}>
              <thead>
                <tr>
                  <th>Insumo</th>
                  <th>Cant. necesaria</th>
                  <th>Stock actual</th>
                  <th>Suficiente</th>
                </tr>
              </thead>
              <tbody>
                {recipe.ingredients.filter(item => item.type !== "intermediate").length > 0 ? (
                  recipe.ingredients.filter(item => item.type !== "intermediate").map(item => {
                    const needed = item.quantity * quantity;
                    const stock = getIngredientStock(item.id);
                    const ok = stock >= needed;
                    return (
                      <tr key={item.id}>
                        <td><strong>{getIngredientName(item.id)}</strong></td>
                        <td>{needed} {getIngredientUnit(item.id)}</td>
                        <td className={ok ? "stock-ok" : "stock-empty"}>{stock} {getIngredientUnit(item.id)}</td>
                        <td>{ok ? <span className="stock-ok">✓</span> : <span className="stock-empty">✕</span>}</td>
                      </tr>
                    );
                  })
                ) : (
                  <tr><td colSpan="4" className="empty-table">Todos los ingredientes de esta receta son productos intermedios.</td></tr>
                )}
              </tbody>
            </table>
          )}

          {/* Resultado de producción */}
          {result && (
            <div className="inv-header" style={{ marginTop: 16 }}>
              <span className="badge badge-success">
                Producido: {result.quantity} x {result.product} — Costo lote: {formatCurrency(result.batchCost)} — Costo unit: {formatCurrency(result.avgCost)}
              </span>
            </div>
          )}

          {/* Historial de producción */}
          {logs.length > 0 && (
            <div style={{ marginTop: 24 }}>
              <h4>Historial de producción</h4>
              <table className="inv-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Producto</th>
                    <th>Cant.</th>
                    <th>Costo lote</th>
                    <th>Costo unit.</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map(entry => (
                    <tr key={entry.id}>
                      <td>{entry.timestamp}</td>
                      <td><strong>{entry.product}</strong></td>
                      <td>{entry.quantity}</td>
                      <td>{formatCurrency(entry.batchCost)}</td>
                      <td>{formatCurrency(entry.avgCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
