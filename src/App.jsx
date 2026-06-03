import { useState } from "react";

function App() {
  const [orders, setOrders] = useState([]);

  const [client, setClient] = useState("");
  const [address, setAddress] = useState("");
  const [product, setProduct] = useState("Pulled Pork");
  const [quantity, setQuantity] = useState(1);

  const addOrder = () => {
    const newOrder = {
      client,
      address,
      product,
      quantity,
    };

    setOrders([...orders, newOrder]);

    // limpiar formulario
    setClient("");
    setAddress("");
    setQuantity(1);
  };

  return (
    <div style={{ padding: "20px" }}>
      <h1>BurgerOS 🍔</h1>

      <h2>Nuevo Pedido</h2>

      <div>
        <input
          placeholder="Cliente"
          value={client}
          onChange={(e) => setClient(e.target.value)}
        />

        <input
          placeholder="Dirección"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />

        <select
          value={product}
          onChange={(e) => setProduct(e.target.value)}
        >
          <option>Pulled Pork</option>
          <option>Chicharrón</option>
          <option>Vegetariana</option>
        </select>

        <input
          type="number"
          placeholder="Cantidad"
          value={quantity}
          onChange={(e) => setQuantity(Number(e.target.value))}
        />

        <button onClick={addOrder}>
          Agregar Pedido
        </button>
      </div>

      <hr />

      <h2>Pedidos</h2>

      {orders.length === 0 ? (
        <p>No hay pedidos aún</p>
      ) : (
        orders.map((order, index) => (
          <div key={index} style={{ marginBottom: "10px" }}>
            <h3>{order.client}</h3>
            <p>{order.address}</p>
            <p>
              {order.product} x {order.quantity}
            </p>
          </div>
        ))
      )}
    </div>
  );
}

export default App;