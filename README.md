# KrishiHaat API

Express and MongoDB backend for KrishiHaat, a Bangladesh marketplace for pre-ordering harvests from verified farmer groups. The API enforces role permissions, calculates BDT totals, validates hosted SSLCommerz sandbox payments, and updates stock atomically.

- [Live website](https://krishihaat-client-sigma.vercel.app/)
- [Live API health](https://krishihaat-server-flame.vercel.app/api/health)
- [Frontend repository and demo account instructions](https://github.com/shahanawsnokib/krishiHat-a-10#try-the-assignment)
- [Architecture and API contracts](docs/ARCHITECTURE.md)
- [Server code map for maintainers](docs/CODE_MAP.md)
- [Deployment and operations](docs/OPERATIONS.md)

## Run locally

Use Node.js 20.19 or later, npm, and a MongoDB Atlas database or MongoDB replica set. Transactions are required for payment confirmation and batch status changes.

~~~powershell
npm ci
Copy-Item .env.example .env
~~~

Set `MONGODB_URI`, `DB_NAME`, and `BETTER_AUTH_SECRET` in `.env`. Use a separate development database. Generate a local Better Auth secret with:

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run dev
~~~

Open [localhost:5000/api/health](http://localhost:5000/api/health). Start the frontend separately on port 3000. Both email/password and Google sign-in use Better Auth. Existing Firebase settings support legacy compatibility and are optional for the current frontend.

| Settings | Required for |
| --- | --- |
| `MONGODB_URI`, `DB_NAME` | Database connection. The default database name is `krishihaat`. |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `CLIENT_URL` | Session signing, auth origin, and the allowed browser origin. Default local origins are in `.env.example`. |
| `SERVER_URL`, `SSL_STORE_ID`, `SSL_STORE_PASSWORD` | Hosted SSLCommerz sandbox and public return/IPN URLs. SSLCommerz needs a publicly reachable callback server. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth. Set both or leave both blank. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Harvest Assistant. The model has a server default. |
| `RESEND_API_KEY`, `PASSWORD_RESET_FROM` | Password reset email. Use a verified sender for general delivery. |
| `DEMO_ADMIN_PASSWORD`, `DEMO_USER_PASSWORD` | Local demo seed accounts. Set different passwords. |
| `ADMIN_EMAIL` | Exact email of an existing account for one-time administrator provisioning. |

## Seed data and administrator setup

With a development database selected, set the demo passwords and run:

~~~powershell
npm run seed:demo
~~~

The seed creates demo buyers and an admin, two verified operators, eight crops, twelve batches, and labeled payment fixtures. These payment fixtures do not use the gateway. The script only manages its own tagged demo accounts. To provision an administrator for an existing account, set `ADMIN_EMAIL` and run `npm run seed:admin` against the intended database. After a role change, sign out and back in to refresh the dashboard session.

Share sandbox demo credentials with the evaluator privately. Never commit credentials, raw reset links, or customer delivery details.

## Tests and dependencies

~~~powershell
npm test
npm start
~~~

`npm test` checks catalog pagination and filtering, quantity, Bangladesh harvest cutoff, price arithmetic, batch transitions, duplicate payment confirmation, amount mismatch, and refund/risk outcomes. `npm start` starts the app without the development file watcher.

Main runtime packages are Express, CORS, dotenv, Better Auth, its MongoDB adapter, MongoDB, Mongoose, and Vercel Functions. The Firebase Admin package supports the legacy compatibility path. SSLCommerz, Gemini and Resend are called from the server over HTTPS.
