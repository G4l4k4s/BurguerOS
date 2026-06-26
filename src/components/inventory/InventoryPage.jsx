import { useState } from "react";
import IngredientList from "./IngredientList";
import RecipeEditor from "./RecipeEditor";
import ProjectionView from "./ProjectionView";

const TABS = [
  { key: "ingredients", label: "Ingredientes" },
  { key: "recipes", label: "Recetas" },
  { key: "project", label: "Proyección" },
];

export default function InventoryPage({ orders }) {
  const [tab, setTab] = useState("ingredients");

  return (
    <div className="card">
      <div className="card-header">
        <h2>Inventario</h2>
      </div>

      <div className="inv-tabs">
        {TABS.map(t => (
          <button
            key={t.key}
            className={`filter-btn ${tab === t.key ? "active" : ""}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "ingredients" && <IngredientList />}
      {tab === "recipes" && <RecipeEditor />}
      {tab === "project" && <ProjectionView orders={orders} />}
    </div>
  );
}
