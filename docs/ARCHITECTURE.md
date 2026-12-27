# KrishiHaat architecture

## System boundaries

~~~mermaid
flowchart LR
  U["Browser"] --> N["Next.js App Router"]
  N -->|"API rewrites and server-side catalog reads"| E["Express API"]
  E -->|"Better Auth sessions, Mongoose models and transactions"| M["MongoDB Atlas"]
  U -->|"Hosted sandbox checkout"| S["SSLCommerz sandbox"]
  E -->|"Initialize and validate transactions"| S
  S -->|"Return callbacks and IPN"| E
  E -->|"Open harvest context"| G["Google Gemini"]
  E -->|"Password reset email"| R["Resend"]
~~~

The client renders the public storefront and role workspaces. An Express monolith owns account access, order and payment rules, and persistent application state. Each feature exposes routes and controllers and keeps its rules in a feature service or a shared payment service. The API reads current permissions from MongoDB. Frontend role guards control navigation.

## Accounts and access

Better Auth stores browser sessions and issues five-minute JWTs for protected requests. Express validates the JWT and checks the backing session and account state for every protected request. Missing or invalid authentication returns HTTP 401. Insufficient permissions return HTTP 403. Queries use the authenticated account ID to scope records.

| Role | Access |
| --- | --- |
| Public | Open catalog and batch details; signup as buyer or farmer group. |
| Buyer | Create pre-orders, start sandbox checkout, see own orders and payments, use the Gemini assistant. |
| Operator | View own batches and orders. Batch creation, editing and state changes require verification. |
| Administrator | Manage master crops and operator verification; inspect all batches, orders and payments; view platform analytics. |

The persisted Better Auth buyer role is `user`. The API and UI call it `buyer`. Google registrations default to buyer. Public signup cannot grant admin access. Password reset links expire in 30 minutes, are single-use, and revoke existing sessions after reset.

## Application data

| Collection | Main responsibility and relationships |
| --- | --- |
| `users` | Profile, role, operator verification and account disable state. It also stores the Better Auth user record. |
| `crops` | Unique crop definitions, categories, seasons and active state. |
| `batches` | Harvest offer linked to crop and operator. Stores total and booked kilograms, terms, harvest date and fulfilment status. |
| `orders` | Buyer reservation linked to batch, with snapshots of quantity, price, farm and buyer details. Stores totals as integer paisa and has a unique gateway transaction reference. |
| `payments` | Payment events linked to order and batch. The unique pair of transaction reference and status supports repeat callback handling. |

Better Auth maintains its own supporting session, account, verification and JWT-key records. Checkout availability is derived from `totalKg - bookedKg`. Catalog search, filters, sorting and pagination use MongoDB. Dashboard summaries use MongoDB aggregation.

## Order and payment flow

1. The buyer selects an open batch and enters a whole quantity within the minimum and available stock. The API calculates the total from its stored price and delivery charge.
2. The server rejects new orders and checkout starts after the harvest date in Bangladesh. It rechecks stock and price before opening SSLCommerz.
3. The success callback or IPN triggers server-to-server validation of the gateway transaction, amount and BDT currency. The API records the payment with Mongoose and updates the order and stock in one transaction.
4. Duplicate callbacks preserve the first stock update. A valid payment without enough stock becomes **Cancelled · Refund pending**. A risk-flagged payment becomes **Review pending** for manual review. An already-started checkout can still be validated after the date cutoff.
5. Operators move batches from **Open → Dispatched → Delivered**, or **Open → Cancelled**. Paid orders follow fulfilment updates. Batch cancellation marks paid orders **Refund pending**. Refund execution is a separate manual process.

## API map

Prefix all paths in this table with `/api`.

| Method and route | Access or purpose |
| --- | --- |
| `GET /health` | Public MongoDB readiness. |
| `/auth/*` | Better Auth registration, sign-in, sessions, OAuth, JWT and password reset. |
| `GET /crops`, `GET /batches`, `GET /batches/:id` | Public catalog. Batch query supports `search`, `category`, `district`, `sort`, `page`, `limit`, and `inStock`. |
| `GET /users/me`, `GET /dashboard` | Authenticated profile and role-scoped metrics. |
| `POST /orders`, `GET /orders/mine`, `GET /payments/mine` | Buyer pre-order and private history. |
| `GET /orders/:id` | Order owner or administrator. |
| `GET /payments/status`, `POST /payments/:id/start` | Public checkout readiness and buyer-only checkout initialization, respectively. |
| `POST /payments/ipn`, `/payments/success`, `/payments/fail`, `/payments/cancel` | Form-encoded SSLCommerz callbacks. |
| `GET /batches/mine` | Operator’s own batches. |
| `POST /batches`, `PATCH/DELETE /batches/:id`, `PATCH /batches/:id/status` | Verified operator and batch owner where applicable. |
| `GET /batches/:id/orders` | Batch owner or administrator. |
| `GET /users`, `PATCH /users/:id/verify`, `PATCH /users/:id/disable` | Administrator access management. |
| `GET /crops/all`, `POST /crops`, `PATCH/DELETE /crops/:id` | Administrator crop management. |
| `GET /batches/all`, `GET /orders/all`, `GET /payments/all` | Administrator oversight. |
| `POST /ai/harvest-assistant` | Buyer assistant. The server includes relevant open harvest data in the Gemini prompt. |
