# KrishiHaat server code map

Use this guide to find the code behind a screen or API request. For the system diagram, data model, and endpoint list, see [Architecture](ARCHITECTURE.md). For environment variables and start commands, see the [server README](../README.md#run-locally).

## Start here

| File or folder | What you’ll find |
| --- | --- |
| [`index.js`](../index.js) | Local entry point. It connects to MongoDB, starts the HTTP listener, and closes the connection on shutdown. |
| [`app.js`](../app.js) | Express setup, CORS, Better Auth, route mounting, and shared error responses. Vercel uses the exported request handler here. |
| [`config/db.js`](../config/db.js) and [`config/models.js`](../config/models.js) | The shared database connection, indexes, and registration of the five Mongoose models. |
| [`middleware/auth.js`](../middleware/auth.js) | Token verification, active session checks, role checks, and operator approval. |
| [`modules/`](../modules) | Feature code. Read the route first, then the controller, then the service or model it calls. |
| [`routes/`](../routes) | Re-exports of feature routers used by `app.js`. Edit the actual route in `modules/`. |
| [`utils/http.js`](../utils/http.js) and [`utils/harvest.js`](../utils/harvest.js) | Shared validation, ObjectId conversion, availability, price calculations in paisa, harvest dates, and status rules. |

Routes describe the URL and who can call it. Controllers read the request and send the response. Services apply the business rules and query the database. Models define Mongoose fields and collections.

## Find a feature

| Change or problem | Files to open |
| --- | --- |
| Signup, login, Google callback, reset link, or profile photo validation | [Better Auth configuration](../config/better-auth.js), [authorization middleware](../middleware/auth.js), [reset email delivery](../services/password-reset-email.js) |
| User list, operator approval, or disabled account | [User routes](../modules/users/users.route.js), [user controller](../modules/users/users.controller.js), [user service](../modules/users/user.service.js) |
| Create or deactivate a crop, or check why a crop cannot be deleted | [Crop controller](../modules/crops/crops.controller.js), [crop validation service](../modules/crops/crop.service.js), [crop model](../modules/crops/crop.model.js) |
| Search, filter, sort, or paginate the harvest catalog | [Batch routes](../modules/batches/batches.route.js), [catalog query service](../modules/batches/batch.service.js) |
| Create a batch, edit its terms, view its buyers, or change fulfilment status | [Batch controller](../modules/batches/batches.controller.js), [batch model](../modules/batches/batch.model.js), [harvest rules](../utils/harvest.js) |
| Create a buyer order, enforce the harvest cutoff, or change price checks | [Order routes](../modules/orders/orders.route.js), [order controller](../modules/orders/orders.controller.js), [order service](../modules/orders/order.service.js), [checkout controller](../modules/payments/payments.controller.js) |
| Start checkout, validate a return, record a payment, or investigate stock | [Payment routes](../modules/payments/payments.route.js), [payment controller](../modules/payments/payments.controller.js), [SSLCommerz integration](../services/sslcommerz.js), [confirmation transaction](../services/confirm-payment.js), [payment record service](../modules/payments/payment.service.js) |
| Dashboard counts, revenue, or the order status chart | [Dashboard route](../modules/dashboard/dashboard.route.js), [dashboard aggregation service](../modules/dashboard/dashboard.service.js) |
| Gemini timeout, inventory context, or assistant instructions | [Assistant routes](../modules/ai/ai.route.js), [assistant controller](../modules/ai/ai.controller.js), [Gemini service](../modules/ai/ai.service.js) |
| Demo data or provisioning an administrator | [Demo seed](../scripts/seed-demo.js), [admin provisioning script](../scripts/create-admin.js) |

## Follow a pre-order through the code

1. `POST /api/orders` uses the [order router](../modules/orders/orders.route.js). Express verifies the bearer token, reads the buyer’s account, and checks the role.
2. `createOrder` in the [order controller](../modules/orders/orders.controller.js) calls `createUnpaidOrder` in the [order service](../modules/orders/order.service.js). That service reads the batch, checks the date and stock, and stores the total in paisa. The order starts unpaid.
3. `POST /api/payments/:id/start` goes to `startCheckout` in the [payment controller](../modules/payments/payments.controller.js). It checks order ownership, price and availability again, then obtains a hosted sandbox URL from [SSLCommerz](../services/sslcommerz.js).
4. On success or IPN, the controller asks SSLCommerz to validate the payment. [`confirmPayment`](../services/confirm-payment.js) then records the payment and updates stock and order status inside one MongoDB transaction. Read this file first when investigating duplicate payments or refund-pending orders.

## Troubleshoot a request

| Symptom | First check |
| --- | --- |
| Local server won’t start or health check fails | Confirm the server is using the intended database and environment. Start with [`index.js`](../index.js) and [`config/db.js`](../config/db.js). |
| HTTP 401 | Check the bearer token and its backing session in [auth middleware](../middleware/auth.js). |
| HTTP 403 | Check the current role, disabled state, and operator approval in [auth middleware](../middleware/auth.js) and the feature route. |
| HTTP 404 | Check the URL in [`app.js`](../app.js) and its feature route, then check whether the current account owns the record. |
| Checkout returns a conflict | Check the [checkout controller](../modules/payments/payments.controller.js) for price changes, stock, harvest cutoff, and existing sessions. |
| A payment is under review or pending refund | Compare the order and payment by gateway transaction reference and follow the [operations guide](OPERATIONS.md#database-and-incidents). |

## Check a change before committing

Run `npm test` from the server folder. Start with [catalog tests](../tests/catalog.test.js) for queries, [harvest tests](../tests/harvest.test.js) for business rules, and [payment tests](../tests/payment.test.js) for the confirmation transaction. For changes to middleware, callbacks, or database access, also test the affected endpoint against a development database and use SSLCommerz sandbox.

To find an endpoint by name across the code:

~~~powershell
rg -n 'startCheckout|confirmPayment' modules services tests
~~~
