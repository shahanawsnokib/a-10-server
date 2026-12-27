# KrishiHaat backend instructions

- Use plain JavaScript, Node.js, Express and Mongoose with the MongoDB driver for transactions.
- Keep one route module per feature. Prefer clear functions and variables over complicated abstractions.
- Explain important logic with detailed comments: why a check exists, how data flows, and what must not be trusted.
- Never trust a role, operator ID, price, paid status or total supplied by a browser. Verify Better Auth JWTs and read roles from MongoDB.
- All MongoDB credentials, Firebase Admin credentials, payment secrets and AI keys must remain in `Server/.env` or a server-only secret store. Do not print them in logs.
- Do not expose a public endpoint that sets an order to paid. Validate through the gateway, use a database transaction, and handle duplicate callbacks.
- Keep SSLCommerz sandbox-only until a separately authorized and tested production integration is ready.
- Run `npm test`, check JavaScript syntax, and test actual API requests when a database and dependencies are available.
- Do not modify frontend components unless the user requests frontend integration.
