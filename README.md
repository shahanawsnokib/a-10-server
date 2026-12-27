# KrishiHaat backend

This is a beginner-friendly Node.js, Express.js and MongoDB REST API. It uses Mongoose, Better Auth, and MongoDB transactions. Express verifies bearer JWTs and reads the current role from MongoDB.

## Live API

- Health: https://krishihaat-server-flame.vercel.app/api/health
- Client: https://krishihaat-client-sigma.vercel.app
- [Frontend repository](https://github.com/shahanawsnokib/krishiHat-a-10)

## Password reset email

Set `RESEND_API_KEY` and `PASSWORD_RESET_FROM` in the server environment. Use a sender on a verified Resend domain. On Vercel, add both variables to the server project and redeploy. Keep the API key out of the client environment.

Reset links expire after 30 minutes and can be used once. Saving a new password revokes existing sessions. Without email configuration, the request form reports that reset email is unavailable.

## 1. Start the backend

Open a terminal at the project root:

```powershell
cd Server
npm install
```

Open `Server/.env`. Set `MONGODB_URI` to your MongoDB Atlas connection string or your local MongoDB URI. Keep the actual URI private. Set `DB_NAME=krishihaat` and `PORT=5000`.

```powershell
npm run dev
```

Open `http://localhost:5000/api/health`. A successful database connection returns `status: ok`.

**MongoDB Atlas or a replica set is required for transactions** used in payment confirmation and harvest status changes. A standalone local MongoDB server can handle basic CRUD, but not these multi-document workflows. The database and indexes are created automatically at startup.

## 2. Project structure

```text
Server/
  index.js                 # starts the server and connects MongoDB
  app.js                   # Express middleware and API route registration
  config/db.js             # database connection and indexes
  middleware/auth.js       # verify Firebase tokens, check role and approval
  routes/
    users.js               # profile, admin user management, verification
    crops.js               # crop master data
    batches.js             # public catalog and operator management
    orders.js              # buyer pre-orders and order history
    payments.js            # sandbox checkout and validated callbacks
    dashboard.js           # MongoDB aggregation analytics
  services/
    sslcommerz.js          # calls the sandbox gateway
    confirm-payment.js     # transaction-safe payment and stock updates
  utils/
    http.js                # validation and response helpers
    harvest.js             # reusable business rules
  scripts/create-admin.js   # explicitly configure the first admin
  tests/                  # standalone harvest and payment-rule tests
  .env                     # local private settings (ignored by Git)
  .env.example             # shareable template without secrets
```

## 3. Login and roles

The API also supports Better Auth sessions. See the [Better Auth setup guide](../client/docs/BETTER_AUTH_SETUP.md) for the Express route and environment settings. The Firebase steps below apply to the legacy bearer-token flow.

1. Create a Firebase project and enable the chosen sign-in providers.
2. Fill the public Firebase web app config in `client/.env`. The existing frontend is still a demo; connecting its login to Firebase is a separate step.
3. Create a Firebase Admin service account credential for the server. Store the credential JSON outside this repository in a secure location. In `Server/.env`, set `FIREBASE_PROJECT_ID` and `GOOGLE_APPLICATION_CREDENTIALS` (absolute path to the JSON file).
4. The real client must send `Authorization: Bearer <Firebase ID token>` to protected routes.
5. To provision a Better Auth administrator, first create a regular account through the website. Set `ADMIN_EMAIL` to that account in `Server/.env`, then run `npm run seed:admin` from `Server/`. Use the intended MongoDB environment and sign out and back in after the role changes. Public signup cannot grant admin access.

## 4. API endpoints

All paths below start with `http://localhost:5000/api`. POST and PATCH requests normally use JSON. The payment callbacks use form-encoded bodies.

| Method | Route | Access |
| --- | --- | --- |
| GET | `/health` | Public |
| POST | `/users` | Firebase authenticated, register profile |
| GET/PATCH | `/users/me` | Registered user |
| GET | `/users` | Admin |
| PATCH | `/users/:id/verify` | Admin |
| PATCH | `/users/:id/disable` | Admin |
| GET | `/crops` | Public, active crops |
| GET | `/crops/all` | Admin |
| POST/PATCH/DELETE | `/crops` or `/crops/:id` | Admin (delete deactivates) |
| GET | `/batches` | Public (search, category and district filters) |
| GET | `/batches/:id` | Public |
| GET | `/batches/mine` | Operator |
| GET | `/batches/all` | Admin |
| POST | `/batches` | Verified operator |
| PATCH | `/batches/:id` | Verified owner |
| PATCH | `/batches/:id/status` | Verified owner |
| GET | `/batches/:id/orders` | Owner or admin |
| POST | `/orders` | Buyer |
| GET | `/orders/mine` | Buyer |
| GET | `/orders/all` | Admin |
| GET | `/orders/:id` | Buyer owner or admin |
| POST | `/payments/:id/start` | Buyer owner |
| POST | `/payments/ipn`, `/success`, `/fail`, `/cancel` (under `/payments`) | Gateway callbacks |
| GET | `/dashboard` | Registered user, role-specific results |

### Example buyer order body

```json
{
  "batchId": "REPLACE_WITH_A_REAL_MONGODB_ID",
  "quantity": 5,
  "district": "Dhaka",
  "address": "Sample delivery address",
  "phone": "01700000000"
}
```

Do not send prices or buyer IDs: the backend determines them securely. A successful order begins in `Awaiting payment`. `POST /api/payments/:id/start` accepts a `postcode` and returns a sandbox checkout URL. Payment confirmation increments booked kg only after direct gateway validation; a late payment without sufficient stock becomes refund pending. The frontend must display the actual API result. No automatic refund API or risk-review/reconciliation workflow is implemented yet.

## 5. Payment sandbox setup

The catalog shows checkout-enabled MongoDB harvests separately from sample data. An authenticated buyer can start sandbox checkout from a database-backed harvest. The public `GET /api/payments/status` endpoint reports whether sandbox credentials are configured. The return page checks the buyer’s saved order through the protected API.

Set `SSL_STORE_ID` and `SSL_STORE_PASSWORD` using your SSLCommerz sandbox account. `SERVER_URL` must be a reachable HTTPS URL for gateway callbacks, and configure the IPN listener to `/api/payments/ipn`. The server is hardcoded to SSLCommerz sandbox, not live. Never replace sandbox URLs with live ones until you have tested and secured the complete payment, failure, reconciliation and refund workflows.

## 6. Development status and verification

```powershell
npm test
```

Tests cover availability, order quantities, monetary arithmetic, date validation, batch lifecycle, duplicate payment callbacks, amount mismatches, insufficient stock, and payment risk flags. These tests use a database stand-in, not real database transactions. Live MongoDB, Firebase, and checkout integration require your actual configuration. The frontend is not yet connected to these endpoints. Gemini is planned for a separate integration (no AI key required for current API). Use actual service responses, not the old demo login or demo payment status, when integrating the frontend.

## Assignment seed data

Set different `DEMO_USER_PASSWORD` and `DEMO_ADMIN_PASSWORD` values in `.env`, then run `npm run seed:demo` against the intended Atlas database. This seeds eight crops, two verified operators, twelve batches, and four labeled sample payments. No payment provider requests occur during seeding. Use the published client README for the demo account emails.

## Gemini

Set `GEMINI_API_KEY` on the server. The protected `POST /api/ai/harvest-assistant` route supplies only public harvest records to Gemini and returns its answer.
