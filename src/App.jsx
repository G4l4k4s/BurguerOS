import { useState } from "react";

function App() {
  const [orders, setOrders] = useState([]);

  return (
    <div style={{ padding: "20px" }}>
      <h1>BurgerOS 🍔</h1>

      <h2>Nuevo Pedido</h2>

      <div>
        <input placeholder="Cliente" />
        <input placeholder="Dirección" />

        <select>
          <option>Pulled Pork</option>
          <option>Chicharrón</option>
          <option>Vegetariana</option>
        </select>

        <input type="number" placeholder="Cantidad" />
        <button>Agregar Pedido</button>
      </div>

      <hr />

      <h2>Pedidos</h2>

      {orders.length === 0 ? (
        <p>No hay pedidos aún</p>
      ) : (
        orders.map((order, index) => (
          <div key={index}>
            <h3>{order.client}</h3>
            <p>{order.address}</p>
            <p>{order.product} x {order.quantity}</p>
          </div>
        ))
      )}
    </div>
  );
}

export default App;