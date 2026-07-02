// Contenedor de la sección de inventario con sub-pestañas: Ingredientes, Productos, Recetas, Producción, Proyección, Compras, Costeo

import { useState } from "react";
import IngredientList from "./IngredientList";
import ProductList from "./ProductList";
import RecipeEditor from "./RecipeEditor";
import ProductionRegister from "./ProductionRegister";
import ProjectionView from "./ProjectionView";
import PurchaseRegister from "./PurchaseRegister";
import CostingView from "./CostingView";

const TABS = [
  { key: "ingredients", label: "Ingredientes" },
  { key: "products", label: "Productos" },
  { key: "recipes", label: "Recetas" },
  { key: "production", label: "Producción" },
  { key: "project", label: "Proyección" },
  { key: "purchases", label: "Compras" },
  { key: "costing", label: "Costeo" },
];

export default function InventoryPage({ orders }) {
  const [tab, setTab] = useState("ingredients");

  return (
    <div className="card">
      <div className="card-header">
        <h2>Inventario</h2>
      </div>

      {/* Sub-pestañas de inventario */}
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

      {tab === "ingredients" && <IngredientList key="ingredients" />}
      {tab === "products" && <ProductList key="products" />}
      {tab === "recipes" && <RecipeEditor key="recipes" />}
      {tab === "production" && <ProductionRegister key="production" />}
      {tab === "project" && <ProjectionView key="project" orders={orders} />}
      {tab === "purchases" && <PurchaseRegister key="purchases" />}
      {tab === "costing" && <CostingView key="costing" />}
    </div>
  );
}
