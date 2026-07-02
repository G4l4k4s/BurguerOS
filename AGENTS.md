# BurgerOS — Contexto para Agentes de IA

## Descripción del proyecto

Sistema de gestión de pedidos para restaurante (hamburguesería). PWA con frontend React + backend Express que permite crear pedidos manuales y recibirlos automáticamente por WhatsApp.

## Stack tecnológico

- Frontend: React 19, Vite 8, vanilla CSS
- Backend: Express 4, Socket.io 4
- WhatsApp: whatsapp-web.js (Puppeteer/Chrome headless)
- Persistencia: JSON flat files en `server/data/`
- PWA: vite-plugin-pwa con Workbox

## Convenciones de código

- **Idioma**: UI en español, comentarios en español
- **CSS**: Clases con nombres descriptivos en inglés (kebab-case), CSS personalizado sin frameworks
- **Componentes**: Funcionales con hooks, archivos .jsx
- **Estado global**: Manejo en App.jsx con useState/useCallback, sin stores externos
- **API**: Cliente HTTP en src/services/api.js, todas las funciones son async
- **Backend**: ES modules (import/export), Express con rutas REST
- **IDs**: Generados con Date.now().toString(36) + Math.random().toString(36).slice(2, 9)

## Archivos clave

| Archivo | Propósito |
|---|---|
| `src/App.jsx` | Estado global, eventos Socket.io, CRUD de pedidos, notificaciones |
| `src/components/orders/OrderForm.jsx` | Formulario para crear pedidos manuales |
| `src/components/orders/LiveOrders.jsx` | Tablero Kanban de pedidos activos |
| `src/components/orders/OrderHistory.jsx` | Historial filtrable de pedidos |
| `src/components/inventory/IngredientList.jsx` | CRUD de ingredientes |
| `src/components/inventory/RecipeEditor.jsx` | Asignación ingredientes → productos |
| `src/components/inventory/ProjectionView.jsx` | Proyección de insumos |
| `src/components/whatsapp/WhatsAppStatus.jsx` | Conexión WhatsApp + QR |
| `src/services/api.js` | Cliente HTTP (fetch) para API REST |
| `src/services/socket.js` | Cliente Socket.io |
| `src/services/storage.js` | localStorage para pedidos offline |
| `src/utils/helpers.js` | Funciones auxiliares (ID, formato COP, fecha) |
| `server/index.js` | Servidor Express + Socket.io + rutas API |
| `server/whatsapp.js` | Cliente WhatsApp Web (whatsapp-web.js) |
| `server/parser.js` | Parseo NLP de mensajes WhatsApp |
| `server/store.js` | CRUD pedidos en archivo JSON |
| `server/inventory.js` | CRUD ingredientes, recetas, proyección |

## Comandos de desarrollo

```bash
npm run dev          # Frontend + servidor simultáneamente
npm run dev:client   # Solo frontend (Vite en :5173)
npm run build        # Build de producción
npm run lint         # ESLint
```

Servidor backend se ejecuta en `:3001`, frontend en `:5173` con proxy a `/api`.

## Reglas al editar

1. Mantener el estilo de código existente (sin TypeScript, sin librerías externas nuevas)
2. UI en español (labels, mensajes, notificaciones)
3. Las funciones de API son asíncronas y usan try/catch para errores
4. Los pedidos se persisten en localStorage además del servidor (offline-first)
5. No agregar autenticación — app de un solo usuario
6. Los estilos van en App.css con variables CSS de index.css
7. Los IDs de ingredientes se generan a partir del nombre (lowercase, guiones bajos)
8. Los precios están en COP sin decimales

## Modelos de datos

```
Order {
  id: string,
  client: string,
  address: string,
  items: [{ id, product, quantity, unitPrice, modifications? }],
  status: "pending" | "preparing" | "ready" | "delivered",
  source: "local" | "whatsapp",
  senderNumber?: string,
  notes?: string,
  createdAt: number (timestamp)
}

Ingredient {
  id: string,
  name: string,
  unit: string,
  stock: number
}

Recipe {
  product: string,
  ingredients: [{ id: string, quantity: number }]
}
```

## Flujo WhatsApp

1. Cliente recibe mensaje → parser.js extrae productos/nombre/dirección
2. Si falta información, conversación multi-paso (pregunta nombre → dirección → modificaciones)
3. Se crea pedido con source: "whatsapp" → se emite evento Socket.io "order:new"
4. Frontend muestra notificación y agrega pedido al state
5. Al cambiar estado, se envía notificación WhatsApp al cliente (si tiene senderNumber)
