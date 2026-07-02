import { useState, useEffect } from "react";
import * as api from "../../services/api";

function formatCurrency(value) {
  return value ? "$" + Number(value).toLocaleString("es-CO") : "$0";
}

export default function RecipeEditor() {
  const [ingredients, setIngredients] = useState([]);
  const [intermediateProducts, setIntermediateProducts] = useState([]);
  const [finalProducts, setFinalProducts] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    Promise.all([api.getIngredients(), api.getRecipes(), api.getProducts("final"), api.getProducts("intermediate")])
      .then(([ings, recs, finals, intermediates]) => {
        setIngredients(ings);
        setRecipes(recs);
        setFinalProducts(finals);
        setIntermediateProducts(intermediates);
        if (finals.length > 0 && !selected) setSelected(finals[0].name);
      })
      .catch(() => console.warn("Error al cargar datos"));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cargar datos al cambiar de pestaña
  function load() {
    Promise.all([api.getIngredients(), api.getRecipes(), api.getProducts("final"), api.getProducts("intermediate")])
      .then(([ings, recs, finals, intermediates]) => {
        setIngredients(ings);
        setRecipes(recs);
        setFinalProducts(finals);
        setIntermediateProducts(intermediates);
      })
      .catch(() => console.warn("Error al cargar datos"));
  }

  const currentRecipe = recipes.find(r => r.product === selected);
  const recipeIngs = currentRecipe ? currentRecipe.ingredients : [];

  const addIngredient = (ingId) => {
    if (recipeIngs.some(i => i.id === ingId)) return;
    save([...recipeIngs, { id: ingId, type: "ingredient", quantity: 1 }]);
  };

  const addIntermediate = (prodId) => {
    if (recipeIngs.some(i => i.id === prodId)) return;
    save([...recipeIngs, { id: prodId, type: "intermediate", quantity: 1 }]);
  };

  const updateQty = (ingId, qty) => {
    save(recipeIngs.map(i => i.id === ingId ? { ...i, quantity: Math.max(0, Number(qty)) } : i));
  };

  const removeIngredient = (ingId) => {
    save(recipeIngs.filter(i => i.id !== ingId));
  };

  const save = async (ings) => {
    try {
      await api.setRecipe(selected, ings);
      load();
    } catch {
      alert("Error al guardar receta");
    }
  };

  const availableIngredients = ingredients.filter(
    ing => !recipeIngs.some(r => r.id === ing.id)
  );

  const availableIntermediates = intermediateProducts.filter(
    p => !recipeIngs.some(r => r.id === p.id)
  );

  // Calcular costo en vivo
  const liveTotalCost = recipeIngs.reduce((sum, item) => {
    if (item.type === "intermediate") {
      const prod = intermediateProducts.find(p => p.id === item.id);
      if (!prod) return sum;
      const prodRecipe = recipes.find(r => r.product === prod.name);
      if (!prodRecipe) return sum;
      const itemCost = prodRecipe.ingredients.reduce((s, ri) => {
        const ing = ingredients.find(i => i.id === ri.id);
        const unitCost = ing ? (ing.avgCost || 0) : 0;
        return s + unitCost * ri.quantity * item.quantity;
      }, 0);
      return sum + itemCost;
    }
    const ing = ingredients.find(i => i.id === item.id);
    const unitCost = ing ? (ing.avgCost || 0) : 0;
    return sum + unitCost * item.quantity;
  }, 0);

  const currentProduct = finalProducts.find(p => p.name === selected);
  const salePrice = currentProduct ? currentProduct.salePrice : 0;
  const margin = salePrice - liveTotalCost;
  const marginPercent = salePrice > 0 ? Math.round((margin / salePrice) * 100) : 0;

  return (
    <div>
      <div className="inv-header">
        <div className="inv-tabs-sm">
          {finalProducts.map(p => (
            <button key={p.id} className={`filter-btn ${selected === p.name ? "active" : ""}`} onClick={() => setSelected(p.name)}>
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <div className="recipe-editor">
        <div className="inv-header">
          <h3 className="recipe-title">{selected}</h3>
          {currentProduct && (
            <span className="badge badge-info">
              Precio venta: {formatCurrency(salePrice)}
            </span>
          )}
        </div>

        <div className="production-cost-summary" style={{ display: "flex", gap: 16, marginBottom: 12 }}>
          <span><strong>Costo prod.:</strong> {formatCurrency(Math.round(liveTotalCost))}</span>
          <span><strong>Margen:</strong> <span className={margin >= 0 ? "stock-ok" : "stock-empty"}>{formatCurrency(Math.round(margin))}</span></span>
          <span>
            <span className={`badge ${marginPercent >= 30 ? "badge-success" : marginPercent >= 10 ? "badge-warning" : "badge-default"}`}>
              {marginPercent}%
            </span>
          </span>
        </div>

        {recipeIngs.length === 0 && (
          <p className="empty-table">No hay ingredientes en esta receta. Agrega desde la lista.</p>
        )}

        {recipeIngs.map(item => {
          const ing = ingredients.find(i => i.id === item.id);
          const intermediate = intermediateProducts.find(p => p.id === item.id);
          const name = ing ? ing.name : (intermediate ? intermediate.name : item.id);
          const unit = ing ? ing.unit : "porciones";
          let unitCost = 0;
          if (item.type === "intermediate") {
            const prodRecipe = recipes.find(r => r.product === name);
            if (prodRecipe) {
              const subCost = prodRecipe.ingredients.reduce((s, ri) => {
                const subIng = ingredients.find(i => i.id === ri.id);
                return s + (subIng ? (subIng.avgCost || 0) : 0) * ri.quantity;
              }, 0);
              unitCost = subCost;
            }
          } else {
            unitCost = ing ? (ing.avgCost || 0) : 0;
          }
          const lineCost = Math.round(unitCost * item.quantity);
          return (
            <div key={item.id} className="recipe-row">
              <span className="recipe-ing-name">
                {name}
                {item.type === "intermediate" && <span className="badge badge-warning" style={{ marginLeft: 8, fontSize: 11 }}>Prep.</span>}
              </span>
              <div className="recipe-qty">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={item.quantity}
                  onChange={e => updateQty(item.id, e.target.value)}
                  className="qty-input"
                />
                <span className="recipe-unit">{unit}</span>
              </div>
              <span className="recipe-cost">{lineCost > 0 ? formatCurrency(lineCost) : ""}</span>
              <button className="btn btn-sm btn-danger-outline" onClick={() => removeIngredient(item.id)}>✕</button>
            </div>
          );
        })}

        <div className="recipe-add-section" style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {availableIngredients.length > 0 && (
            <select
              value=""
              onChange={e => { if (e.target.value) addIngredient(e.target.value); }}
              className="recipe-select"
              style={{ flex: 1, minWidth: 180 }}
            >
              <option value="">+ Agregar insumo</option>
              {availableIngredients.map(ing => (
                <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>
              ))}
            </select>
          )}
          {availableIntermediates.length > 0 && (
            <select
              value=""
              onChange={e => { if (e.target.value) addIntermediate(e.target.value); }}
              className="recipe-select"
              style={{ flex: 1, minWidth: 180 }}
            >
              <option value="">+ Agregar preparación</option>
              {availableIntermediates.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>
    </div>
  );
}
