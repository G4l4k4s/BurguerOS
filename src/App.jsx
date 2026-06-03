import { useState } from "react";

function App() {
  const [orders, setOrders] = useState([]);
  const [items, setItems] = useState([]);
  const [client, setClient] = useState("");
  const [address, setAddress] = useState("");
  const [product, setProduct] = useState("Pulled Pork");
  const [quantity, setQuantity] = useState(1);
  const [modifications, setModifications] = useState("");

  const PRODUCTS = {
    "Pulled Pork": 12000,
    "Chicharrón": 12000,
    "Vegetariana": 12000,
  };

  const addItem = () => {
    const newItem = {
      product,
      quantity,
      modifications,
      unitPrice: PRODUCTS[product],
    };

    setItems([...items, newItem]);

    setModifications("");
    setQuantity(1);

  };


  const addOrder = () => {
    const newOrder = {
      client,
      address,
      items,
    };

    setOrders([...orders, newOrder]);

    setClient("");
    setAddress("");
    setItems([]);
  };

  const currentOrderTotal = items.reduce((total, item) => {
    return total + (item.unitPrice * item.quantity);
  }, 0);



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

        <input
          type="text"
          placeholder="Modificaciones"
          value={modifications}
          onChange={(e) => setModifications(e.target.value)}
        />

        <button onClick={addItem}>
          Agregar Producto
        </button>

        <button onClick={addOrder}>
          Crear Pedido
        </button>
      </div>

      <hr />

      <h2>Pedido Actual</h2>

      {items.length === 0 ? (
        <p>No hay productos agregados</p>
      ) : (
        <>
          {items.map((item, index) => (
            <div key={index}>
              <p>
                {item.product} x {item.quantity}
              </p>

              {item.modifications && (
                <p>
                  Modificaciones: {item.modifications}
                </p>
              )}
            </div>
          ))}

          <h3>
            Total Actual: ${currentOrderTotal.toLocaleString()}
          </h3>
        </>
      )}
    </div>
  );
}

export default App;