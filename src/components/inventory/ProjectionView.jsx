import { useState, useCallback } from "react";
import * as api from "../../services/api";

const PRODUCTS = [
  { name: "Pulled Pork", price: 12000 },
  { name: "Chicharrón", price: 12000 },
  { name: "Vegetariana", price: 12000 },
];

export default function ProjectionView({ orders }) {
  const [quantities, setQuantities] = useState(() => Object.fromEntries(PRODUCTS.map(p => [p.name, 0])));
  const [result, setResult] = useState(null);

  const activeProducts = Object.entries(quantities).filter(([, qty]) => qty > 0);
  const hasValues = activeProducts.length > 0;

  const prefetchFromOrders = () => {
    const q = {};
    for (const p of PRODUCTS) q[p.name] = 0;
    for (const o of orders) {
      if (q[o.product] !== undefined) q[o.product] += o.quantity;
    }
    setQuantities(q);
  };

  const handleProject = useCallback(async () => {
    const ordersList = Object.entries(quantities)
      .filter(([, q]) => q > 0)
      .map(([product, qty]) => ({ product, qty }));
    if (ordersList.length === 0) return;
    try {
      const data = await api.projectIngredients(ordersList);
      setResult(data);
    } catch {
      alert("Error al calcular proyección");
    }
  }, [quantities]);

  return (
    <div>
      <div className="inv-header">
        <h3 className="project-title">Proyección de insumos</h3>
        <span className="badge badge-info">{activeProducts.length} productos</span>
      </div>

      <div className="project-grid">
        {PRODUCTS.map(p => (
          <div key={p.name} className="project-item">
            <label>{p.name}</label>
            <input
              type="number"
              min="0"
              value={quantities[p.name] || 0}
              onChange={e => setQuantities(q => ({ ...q, [p.name]: Math.max(0, Number(e.target.value)) }))}
              className="qty-input"
            />
          </div>
        ))}
      </div>

      <div className="project-actions">
        <button className="btn btn-primary" onClick={handleProject} disabled={!hasValues}>
          Calcular
        </button>
        {orders && orders.length > 0 && (
          <button className="btn btn-outline" onClick={prefetchFromOrders}>
            Usar pedidos actuales
          </button>
        )}
        {result && (
          <button className="btn btn-outline" onClick={() => setResult(null)}>
            Limpiar
          </button>
        )}
      </div>

      {result && (
        <table className="inv-table">
          <thead>
            <tr>
              <th>Ingrediente</th>
              <th>Requerido</th>
              <th>En stock</th>
              <th>Por comprar</th>
            </tr>
          </thead>
          <tbody>
            {result.map(item => (
              <tr key={item.id}>
                <td><strong>{item.name}</strong></td>
                <td className="num">{item.required} {item.unit}</td>
                <td className={item.stock >= item.required ? "stock-ok" : "stock-low"}>
                  {item.stock} {item.unit}
                </td>
                <td className={item.toBuy > 0 ? "to-buy" : "stock-ok"}>
                  {item.toBuy > 0 ? `${item.toBuy} ${item.unit} 🛒` : "✓ Suficiente"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
