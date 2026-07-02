# 🍔 BurgerOS

**Sistema de gestión de pedidos para restaurante** — Aplicación web progresiva (PWA) que permite tomar pedidos, gestionar el inventario y recibir pedidos automáticamente por WhatsApp.

---

## ✨ Características

| Funcionalidad | Descripción |
|---|---|
| **Pedidos manuales** | Formulario rápido para crear pedidos locales con selección de productos, modificaciones y datos del cliente |
| **Pedidos por WhatsApp** | Recepción y parseo automático de pedidos enviados por WhatsApp usando NLP |
| **Notificaciones WhatsApp** | Envío automático de mensajes al cliente cuando cambia el estado de su pedido |
| **Tiempo real** | Actualizaciones en vivo mediante WebSockets (Socket.io) para todos los clientes conectados |
| **Kanban de activos** | Vista tipo tablero con columnas "Pendientes" y "Preparando" |
| **Historial de pedidos** | Lista completa con filtros por estado y acciones (avanzar estado, eliminar) |
| **Inventario** | CRUD de ingredientes con control de stock |
| **Recetas** | Asignación de ingredientes y cantidades a cada producto del menú |
| **Proyección de insumos** | Calculadora de ingredientes necesarios vs. stock actual |
| **Offline-first** | Los pedidos se guardan en localStorage y se sincronizan cuando el servidor vuelve a estar disponible |
| **PWA** | Instalable como aplicación en dispositivos móviles y desktop con service worker |

---

## 📋 Requisitos

- **Node.js** 18+ (versión LTS recomendada)
- **npm** 9+
- **Chrome/Chromium** (para Puppeteer/WhatsApp Web)
- Dependencias de sistema para Puppeteer en Linux:
  ```bash
  sudo apt install -y chromium-browser libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 \
    libcups2 libdrm2 libdbus-1-3 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 \
    libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2
  ```

---

## 🚀 Instalación

```bash
# 1. Clonar el repositorio
git clone <url-del-repo>
cd BurgerOS

# 2. Instalar dependencias del frontend
npm install

# 3. Instalar dependencias del servidor
cd server
npm install
cd ..
```

---

## 🏃 Ejecución

### Desarrollo (frontend + servidor simultáneamente)

```bash
npm run dev
```

Esto inicia:
- **Frontend** en `http://localhost:5173` (Vite con HMR)
- **Servidor** en `http://localhost:3001` (Express + Socket.io)

El frontend redirige las peticiones `/api/*` al servidor mediante proxy.

### Solo servidor

```bash
node server/index.js
```

### Solo frontend

```bash
npm run dev:client
```

### Producción

```bash
npm run build
npm run preview
```

---

## 🎯 Uso de la Aplicación

### Pestaña "Nuevo" — Crear pedido manual

1. Completa los campos: **Cliente**, **Dirección**, **Producto**, **Cantidad**
2. Opcional: agrega **Teléfono** (para notificaciones WhatsApp) y **Modificaciones** (ej: "sin cebolla, extra queso")
3. Haz clic en **"+ Agregar Producto"** para añadir cada artículo
4. Revisa el resumen en "Pedido Actual" — puedes editar cantidades o quitar productos
5. Haz clic en **"Crear Pedido"** para guardar

### Pestaña "Activos" — Pedidos en curso

- Tablero Kanban con dos columnas: **Pendientes** y **Preparando**
- Cada tarjeta muestra: cliente, dirección, productos, tiempo transcurrido y total
- Botón para avanzar al siguiente estado (Pendiente → Preparando → Listo)
- Los pedidos de WhatsApp tienen un borde verde distintivo
- El badge en la pestaña muestra el total de pedidos activos

### Pestaña "Historial" — Todos los pedidos

- Filtros por estado: Todos, Pendientes, Preparando, Listos, Entregados
- Cada pedido muestra: cliente, estado, fuente (local/WhatsApp), teléfono, fecha
- Acciones: avanzar estado o eliminar pedido
- Los pedidos nuevos de WhatsApp muestran una notificación emergente

### Pestaña "Inventario"

**Ingredientes:**
- Lista de ingredientes con nombre, unidad y stock actual
- Botón **"+ Ingrediente"** para agregar nuevos (nombre, unidad, stock inicial)
- Edición inline del stock haciendo clic en **"Stock"**
- Eliminación de ingredientes con el botón **✕**

**Recetas:**
- Selecciona un producto (Pulled Pork, Chicharrón, Vegetariana)
- Agrega ingredientes desde el menú desplegable
- Ajusta la cantidad requerida de cada ingrediente por producto
- Elimina ingredientes de la receta con **✕**

**Proyección:**
- Ingresa cantidades deseadas de cada producto
- Haz clic en **"Calcular"** para ver los ingredientes requeridos vs. stock actual
- Usa **"Usar pedidos actuales"** para precargar cantidades desde pedidos existentes
- La tabla muestra: requerido, en stock, y por comprar

### WhatsApp

- El estado de conexión se muestra en el header (verde = conectado, gris = desconectado)
- Haz clic en **"Conectar WhatsApp"** para escanear el código QR con tu teléfono
- Botón **"Dormir"** para pausar la conexión sin detener el servidor
- Los pedidos entrantes se parsean automáticamente extrayendo: productos, nombre, dirección y modificaciones
- Conversación interactiva: si falta información, el bot pregunta los datos necesarios

---

## 🧱 Arquitectura

```
┌─────────────────────────────────────────────────┐
│                   Cliente (PWA)                  │
│  React + Vite + Socket.io-client + localStorage │
│  ┌─────────┐ ┌──────────┐ ┌──────────────────┐  │
│  │ App.jsx │ │ Services │ │ Components       │  │
│  │ (Estado)│ │ api.js   │ │ OrderForm        │  │
│  │         │ │ socket.js│ │ LiveOrders       │  │
│  │         │ │ storage  │ │ OrderHistory     │  │
│  │         │ │ .js      │ │ Inventory*       │  │
│  └────┬────┘ └──────────┘ └──────────────────┘  │
└───────┼─────────────────────────────────────────┘
        │  HTTP / WebSocket
        │  (proxy :5173 → :3001)
┌───────┼─────────────────────────────────────────┐
│       │           Servidor (Express)             │
│  ┌────┴────┐ ┌──────────┐ ┌──────────────────┐  │
│  │ REST API│ │ Socket   │ │ WhatsApp Client   │  │
│  │ /api/*  │ │ .io      │ │ (whatsapp-web.js) │  │
│  └────┬────┘ └──────────┘ └──────────────────┘  │
│       │                                          │
│  ┌────┴───────────────────────────────────┐      │
│  │  Lógica de negocio                      │      │
│  │  store.js (pedidos)                     │      │
│  │  inventory.js (ingredientes, recetas)   │      │
│  │  parser.js (NLP para WhatsApp)          │      │
│  └─────────────────────────────────────────┘      │
│       │                                          │
│  ┌────┴────┐                                    │
│  │  Archivo│  server/data/                       │
│  │  JSON   │  ├── orders.json                    │
│  │         │  ├── ingredients.json               │
│  │         │  └── recipes.json                   │
│  └─────────┘                                    │
└──────────────────────────────────────────────────┘
```

### Tecnologías

| Capa | Tecnología |
|---|---|
| Frontend | React 19, Vite 8, Socket.io-client |
| Backend | Express 4, Socket.io 4 |
| WhatsApp | whatsapp-web.js (Puppeteer) |
| Persistencia | JSON flat files (server) + localStorage (cliente) |
| PWA | vite-plugin-pwa (Workbox) |
| Tiempo real | WebSockets con fallback a polling |

---

## 📡 API REST

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/orders` | Listar todos los pedidos |
| `GET` | `/api/orders/:id` | Obtener un pedido por ID |
| `POST` | `/api/orders` | Crear un pedido |
| `PUT` | `/api/orders/:id` | Actualizar estado de un pedido |
| `DELETE` | `/api/orders/:id` | Eliminar un pedido |
| `GET` | `/api/whatsapp/status` | Estado de conexión WhatsApp |
| `GET` | `/api/whatsapp/qr` | Obtener código QR como data URL |
| `POST` | `/api/whatsapp/pause` | Pausar cliente WhatsApp |
| `POST` | `/api/whatsapp/resume` | Reanudar cliente WhatsApp |
| `GET` | `/api/inventory/ingredients` | Listar ingredientes |
| `POST` | `/api/inventory/ingredients` | Crear ingrediente |
| `PUT` | `/api/inventory/ingredients/:id` | Actualizar ingrediente |
| `DELETE` | `/api/inventory/ingredients/:id` | Eliminar ingrediente |
| `GET` | `/api/inventory/recipes` | Listar recetas |
| `PUT` | `/api/inventory/recipes/:product` | Guardar receta de un producto |
| `POST` | `/api/inventory/project` | Calcular proyección de ingredientes |

### Eventos Socket.io

| Evento | Dirección | Descripción |
|---|---|---|
| `orders:initial` | Servidor → Cliente | Lista inicial de pedidos al conectar |
| `order:new` | Servidor → Cliente | Nuevo pedido (local o WhatsApp) |
| `order:updated` | Servidor → Cliente | Pedido actualizado (cambio de estado) |
| `order:deleted` | Servidor → Cliente | Pedido eliminado |
| `whatsapp:status` | Servidor → Cliente | Estado de conexión WhatsApp |
| `whatsapp:qr` | Servidor → Cliente | Código QR para escanear |

---

## 📁 Estructura del proyecto

```
BurgerOS/
├── index.html                   # Entrada HTML (PWA)
├── vite.config.js               # Configuración Vite + PWA
├── package.json                 # Dependencias del frontend
├── src/                         # Código fuente del frontend
│   ├── main.jsx                 # Punto de entrada React
│   ├── App.jsx                  # Componente principal (estado global)
│   ├── App.css                  # Estilos de la aplicación
│   ├── index.css                # Estilos globales y variables CSS
│   ├── components/
│   │   ├── orders/              # Componentes de pedidos
│   │   │   ├── OrderForm.jsx    # Formulario de pedido manual
│   │   │   ├── CurrentOrder.jsx # Resumen del pedido antes de crear
│   │   │   ├── LiveOrders.jsx   # Tablero Kanban de pedidos activos
│   │   │   └── OrderHistory.jsx # Historial completo de pedidos
│   │   ├── inventory/           # Componentes de inventario
│   │   │   ├── InventoryPage.jsx    # Contenedor de pestañas
│   │   │   ├── IngredientList.jsx   # CRUD de ingredientes
│   │   │   ├── RecipeEditor.jsx     # Editor de recetas
│   │   │   └── ProjectionView.jsx   # Proyección de insumos
│   │   └── whatsapp/
│   │       └── WhatsAppStatus.jsx   # Estado y QR de WhatsApp
│   ├── services/
│   │   ├── api.js               # Cliente HTTP para API REST
│   │   ├── socket.js            # Cliente Socket.io
│   │   └── storage.js           # Persistencia en localStorage
│   └── utils/
│       └── helpers.js           # Funciones auxiliares
├── server/                      # Servidor backend
│   ├── index.js                 # Servidor Express + Socket.io
│   ├── whatsapp.js              # Cliente WhatsApp Web
│   ├── parser.js                # Parseo NLP de mensajes
│   ├── store.js                 # CRUD de pedidos en archivo JSON
│   ├── inventory.js             # CRUD ingredientes, recetas, proyección
│   ├── data/                    # Datos persistentes (JSON)
│   └── package.json             # Dependencias del servidor
└── README.md
```

---

## 💬 Formato de mensajes WhatsApp

El parser entiende mensajes como:

```
2 Pulled Pork, 1 Chicharrón, soy Juan Pérez, dirección Calle 50 #20-30
```

También soporta conversaciones multi-paso:

1. El cliente envía los productos
2. El bot pregunta el nombre si falta
3. El bot pregunta la dirección si falta
4. El bot pregunta si quiere modificaciones
5. Se confirma y crea el pedido

**Productos reconocidos:** Pulled Pork, Chicharrón, Vegetariana

**Modificaciones:** sin [ingrediente], extra [ingrediente], con [ingrediente]

---

## 🛠️ Comandos disponibles

```bash
npm run dev          # Inicia frontend y servidor simultáneamente
npm run dev:client   # Solo frontend (Vite)
npm run build        # Build de producción
npm run preview      # Vista previa del build
npm run lint         # Ejecuta ESLint
```

---

## 📄 Licencia

MIT
