import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";

export function createBetterAuth(db, mongoClient) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) return null;
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");

  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
    throw new Error("Set both Google OAuth credentials or leave both blank.");
  }

  return betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || process.env.SERVER_URL || "http://localhost:5000",
    secret,
    database: mongodbAdapter(db, { client: mongoClient, transaction: false }),
    trustedOrigins: [process.env.CLIENT_URL || "http://localhost:3000"],
    emailAndPassword: { enabled: true, minPasswordLength: 6 },
    socialProviders: googleClientId ? { google: { clientId: googleClientId, clientSecret: googleClientSecret } } : {},
    account: { accountLinking: { enabled: false } },
    user: {
      modelName: "users",
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "buyer", input: false },
        verified: { type: "boolean", required: false, defaultValue: false, input: false },
        disabled: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
  });
}
