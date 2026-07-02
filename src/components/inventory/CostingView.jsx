import { useState, useEffect, Fragment } from "react";
import * as api from "../../services/api";
import { formatCurrency } from "../../utils/helpers";

export default function CostingView() {
  const [costing, setCosting] = useState([]);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    api.getCosting()
      .then(setCosting)
      .catch(() => console.warn("Error al cargar costeo"));
  }, []);

  const toggleExpand = (product) => {
    setExpanded(expanded === product ? null : product);
  };

  if (costing.length === 0) {
    return (
      <div>
        <p className="empty-table">
          No hay datos de costeo. Asegúrate de tener recetas definidas y compras registradas.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="inv-header">
        <span className="badge badge-info">{costing.length} productos</span>
      </div>

      <table className="inv-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Costo prod.</th>
            <th>Precio venta</th>
            <th>Margen</th>
            <th>%</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {costing.map(c => (
            <Fragment key={c.product}>
              <tr className={expanded === c.product ? "costing-row-active" : ""}>
                <td><strong>{c.product}</strong></td>
                <td>{formatCurrency(c.totalCost)}</td>
                <td>{formatCurrency(c.salePrice)}</td>
                <td className={c.margin >= 0 ? "stock-ok" : "stock-empty"}>
                  {formatCurrency(c.margin)}
                </td>
                <td>
                  <span className={`badge ${c.marginPercent >= 30 ? "badge-success" : c.marginPercent >= 10 ? "badge-warning" : "badge-default"}`}>
                    {c.marginPercent}%
                  </span>
                </td>
                <td className="inv-actions">
                  <button className="btn btn-sm btn-outline" onClick={() => toggleExpand(c.product)}>
                    {expanded === c.product ? "▲" : "▼"}
                  </button>
                </td>
              </tr>
              {expanded === c.product && (
                <tr key={`${c.product}-detail`}>
                  <td colSpan="6" style={{ padding: 0 }}>
                    <table className="inv-table costing-detail">
                      <thead>
                        <tr>
                          <th>Ingrediente</th>
                          <th>Cant.</th>
                          <th>Costo unit.</th>
                          <th>Costo total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(c.ingredients || []).map(ing => (
                          <tr key={`${ing.id}-${ing.level || 0}`} className={ing.type === "intermediate" ? "costing-group-row" : ""}>
                            <td style={{ paddingLeft: 16 + ((ing.level || 0) * 20) }}>
                              {ing.type === "intermediate" ? <strong>▸ {ing.name}</strong> : ing.name}
                            </td>
                            <td>{ing.quantity} {ing.unit}</td>
                            <td>{formatCurrency(ing.unitCost)}</td>
                            <td>{formatCurrency(ing.lineCost)}</td>
                          </tr>
                        ))}
                        <tr className="costing-total-row">
                          <td colSpan="3"><strong>Total</strong></td>
                          <td><strong>{formatCurrency(c.totalCost)}</strong></td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
