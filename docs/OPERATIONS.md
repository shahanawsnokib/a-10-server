# Deployment and operations

## Environments

Run the Next.js client and Express API as separate Vercel projects. Use a separate Atlas database for development. Keep the deployment-specific values in Vercel and local secrets in the ignored server `.env`.

| Project | Production configuration |
| --- | --- |
| Client | `NEXT_PUBLIC_API_URL=https://krishihaat-server-flame.vercel.app/api`. Add public footer settings only when you have approved contact details and social links. |
| Server | `CLIENT_URL=https://krishihaat-client-sigma.vercel.app`. Set both `SERVER_URL` and `BETTER_AUTH_URL` to `https://krishihaat-server-flame.vercel.app`. Configure Atlas, the Better Auth secret, Google, SSLCommerz sandbox, Gemini and Resend using the [environment table](../README.md#run-locally). |

Google Cloud needs the authorized redirect URI `https://krishihaat-client-sigma.vercel.app/api/auth/callback/google`. For local development use `http://localhost:3000/api/auth/callback/google`. SSLCommerz callback URLs use the API deployment and the `/api/payments/*` endpoints described in the [architecture](ARCHITECTURE.md#api-map).

Resend needs a verified sender domain to deliver to general recipients. The `onboarding@resend.dev` sender is for testing with the email on the Resend account. Use a sensitive Vercel variable for the key. Keep reset tokens out of logs and deployment notes.

## Release checklist

1. Run server tests and frontend tests, lint, type checks and build. Review changed configuration keys and target project names.
2. Deploy the server when the API changes. Confirm the API health endpoint, then deploy the client against that API.
3. Smoke-test catalog search, filters and pagination. Sign in as a buyer, operator and admin and verify both allowed actions and cross-role denial.
4. In SSLCommerz sandbox, confirm an order only after a valid payment. Check the payment history and the stock change. Check fail/cancel redirects and verify that replay does not deduct stock.
5. For a password recovery change, confirm actual inbox delivery from the intended sender and complete the reset with a designated test account.
6. Before sharing the assignment, confirm the GitHub commit counts and current seed status. Check for eight active crops, two enabled verified operators, at least ten batches with lifecycle examples, and paid orders. Provide live links and demo credentials through the private submission form.

## Database and incidents

- Confirm MongoDB backups and retention with the Atlas project owner before data migrations or seed changes. Test restores into a separate database. This repository does not schedule backups.
- Roll back application code by promoting the previous known-good deployment of the affected Vercel project. Check client/server compatibility and environment settings afterward. Treat database recovery as a separate operation.
- For checkout problems, inspect order and payment status and reconcile the transaction reference in the sandbox gateway. Investigate **Review pending** and **Refund pending** before changing records. Preserve the original payment history.
- For reset failures, check the configured sender, Resend delivery status and sanitized server logs. An accepted reset request uses a generic response and does not establish that a message reached an inbox.
