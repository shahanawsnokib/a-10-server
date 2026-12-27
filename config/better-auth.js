import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { waitUntil } from "@vercel/functions";
import { sendPasswordResetEmail } from "../services/password-reset-email.js";

function requireMixedCasePassword(password) {
  if (typeof password !== "string" || !/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
    throw new APIError("BAD_REQUEST", { message: "Use uppercase and lowercase letters in your password." });
  }
}

export function createBetterAuth(db, mongoClient) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) return null;
  if (secret.length < 32) throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");

  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
    throw new Error("Set both Google OAuth credentials or leave both blank.");
  }

  const baseURL = process.env.BETTER_AUTH_URL || process.env.SERVER_URL || "http://localhost:5000";
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname);
  const clientURL = process.env.CLIENT_URL || "http://localhost:3000";
  const resetEmailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.PASSWORD_RESET_FROM);

  return betterAuth({
    baseURL,
    plugins: [jwt({
      // Local and deployed auth secrets use separate encrypted signing keys.
      ...(local ? { schema: { jwks: { modelName: "localJwks" } } } : {}),
      disableSettingJwtHeader: true,
      jwt: {
        issuer: baseURL,
        audience: baseURL,
        expirationTime: "5m",
        definePayload: ({ session }) => ({ sid: session.id }),
      },
    })],
    secret,
    database: mongodbAdapter(db, { client: mongoClient, transaction: false }),
    trustedOrigins: [clientURL],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      resetPasswordTokenExpiresIn: 30 * 60,
      revokeSessionsOnPasswordReset: true,
      ...(resetEmailConfigured ? { sendResetPassword: sendPasswordResetEmail } : {}),
    },
    // Vercel must keep the email task alive after the API has responded.
    ...(process.env.VERCEL === "1" ? { advanced: { backgroundTasks: { handler: waitUntil } } } : {}),
    rateLimit: {
      customRules: { "/request-password-reset": { window: 600, max: 5 } },
    },
    socialProviders: googleClientId ? {
      google: {
        clientId: googleClientId,
        clientSecret: googleClientSecret,
        redirectURI: new URL("/api/auth/callback/google", clientURL).href,
      },
    } : {},
    account: { accountLinking: { enabled: false } },
    hooks: {
      before: createAuthMiddleware(async context => {
        if (context.path === "/request-password-reset") {
          if (!resetEmailConfigured) {
            throw new APIError("SERVICE_UNAVAILABLE", { message: "Password reset email is currently unavailable." });
          }
          // The application chooses the only page that should receive reset tokens.
          const redirectTo = new URL("/reset-password", clientURL).href;
          return { context: { ...context, body: { ...context.body, redirectTo } } };
        }
        if (context.path === "/reset-password") {
          requireMixedCasePassword(context.body?.newPassword);
        }
        if (context.path === "/update-user" && typeof context.body?.image === "string") {
          const image = context.body.image;
          const url = URL.canParse(image) ? new URL(image) : null;
          if (image.length > 2048 || url?.protocol !== "https:" || url.username || url.password) {
            throw new APIError("BAD_REQUEST", { message: "Enter a valid HTTPS profile photo URL." });
          }
        }
        if (context.path !== "/sign-up/email") return;
        requireMixedCasePassword(context.body?.password);
        if (!/^(?:\+?880|0)1[3-9]\d{8}$/.test(context.body?.phone?.trim() || "")) {
          throw new APIError("BAD_REQUEST", { message: "Enter a valid Bangladesh mobile number." });
        }
        if (context.body?.requestedRole === "operator" && !context.body?.farmName?.trim()) {
          throw new APIError("BAD_REQUEST", { message: "Enter your farmer group name." });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async user => {
            const { requestedRole, ...profile } = user;
            // Signup offers two roles. Operator approval is a separate admin action.
            const role = requestedRole === "operator" ? "operator" : "user";
            return { data: { ...profile, role, isVerified: false, verified: false } };
          },
        },
      },
    },
    user: {
      modelName: "users",
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "user", input: false },
        isVerified: { type: "boolean", required: false, defaultValue: false, input: false },
        phone: { type: "string", required: false },
        address: { type: "string", required: false },
        farmName: { type: "string", required: false },
        verified: { type: "boolean", required: false, defaultValue: false, input: false },
        disabled: { type: "boolean", required: false, defaultValue: false, input: false },
        requestedRole: { type: "string", required: false },
        district: { type: "string", required: false },
        group: { type: "string", required: false },
      },
    },
  });
}
