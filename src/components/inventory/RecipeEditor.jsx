import { useState, useEffect } from "react";
import * as api from "../../services/api";

const PRODUCTS = ["Pulled Pork", "Chicharrón", "Vegetariana"];

export default function RecipeEditor() {
  const [ingredients, setIngredients] = useState([]);
  const [recipes, setRecipes] = useState([]);
  const [selected, setSelected] = useState(PRODUCTS[0]);

  useEffect(() => {
    Promise.all([api.getIngredients(), api.getRecipes()])
      .then(([ings, recs]) => { setIngredients(ings); setRecipes(recs); })
      .catch(() => console.warn("Error al cargar datos"));
  }, []);

  function load() {
    Promise.all([api.getIngredients(), api.getRecipes()])
      .then(([ings, recs]) => { setIngredients(ings); setRecipes(recs); })
      .catch(() => console.warn("Error al cargar datos"));
  }

  const currentRecipe = recipes.find(r => r.product === selected);
  const recipeIngs = currentRecipe ? currentRecipe.ingredients : [];

  const addIngredient = (ingId) => {
    if (recipeIngs.some(i => i.id === ingId)) return;
    save([...recipeIngs, { id: ingId, quantity: 1 }]);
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

  return (
    <div>
      <div className="inv-header">
        <div className="inv-tabs-sm">
          {PRODUCTS.map(p => (
            <button key={p} className={`filter-btn ${selected === p ? "active" : ""}`} onClick={() => setSelected(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="recipe-editor">
        <h3 className="recipe-title">{selected}</h3>

        {recipeIngs.length === 0 && (
          <p className="empty-table">No hay ingredientes en esta receta. Agrega desde la lista.</p>
        )}

        {recipeIngs.map(item => {
          const ing = ingredients.find(i => i.id === item.id);
          return (
            <div key={item.id} className="recipe-row">
              <span className="recipe-ing-name">{ing ? ing.name : item.id}</span>
              <div className="recipe-qty">
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={item.quantity}
                  onChange={e => updateQty(item.id, e.target.value)}
                  className="qty-input"
                />
                <span className="recipe-unit">{ing ? ing.unit : ""}</span>
              </div>
              <button className="btn btn-sm btn-danger-outline" onClick={() => removeIngredient(item.id)}>✕</button>
            </div>
          );
        })}

        {availableIngredients.length > 0 && (
          <div className="recipe-add">
            <select
              value=""
              onChange={e => { if (e.target.value) addIngredient(e.target.value); }}
              className="recipe-select"
            >
              <option value="">+ Agregar ingrediente</option>
              {availableIngredients.map(ing => (
                <option key={ing.id} value={ing.id}>{ing.name} ({ing.unit})</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
