import "dotenv/config";
import { connectDatabase } from "./config/db.js";
import { createApp } from "./app.js";

// Start listening only after MongoDB is connected. This prevents requests from
// arriving before the collections are ready.
async function startServer() {
  const { client, db, models } = await connectDatabase();
  const app = createApp(db, client, models);
  const port = Number(process.env.PORT || 5000);
  const server = app.listen(port, () => console.log(`KrishiHaat API: http://localhost:${port}`));

  // Close the HTTP server and database pool when stopping development.
  function shutdown() {
    server.close(async () => {
      await client.close();
      process.exit(0);
    });
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

startServer().catch((error) => {
  // Do not print the MongoDB URI or other credentials into logs.
  console.error("Could not start server. Check MongoDB and Server/.env.", error.name || "Error");
  process.exitCode = 1;
});
