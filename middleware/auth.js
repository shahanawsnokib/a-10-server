import { getApps, initializeApp, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { ObjectId } from "mongodb";
import { fail } from "../utils/http.js";

// Keep Firebase token verification for older deployments that use Firebase.
export async function verifyFirebaseToken(req, res, next) {
  const authorization = req.headers.authorization || "";
  if (!authorization.startsWith("Bearer ")) fail(401, "Firebase ID token required.");

  if (!process.env.FIREBASE_PROJECT_ID || !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    fail(503, "Firebase authentication is not configured on the server.");
  }

  if (!getApps().length) {
    initializeApp({ credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID });
  }

  try {
    // true also checks whether the token was revoked or the account disabled.
    req.identity = await getAuth().verifyIdToken(authorization.slice(7), true);
  } catch {
    fail(401, "Invalid or expired authentication token.");
  }
  next();
}

export async function verifyIdentity(req, res, next) {
  const auth = req.app.locals.auth;
  if (!auth) return verifyFirebaseToken(req, res, next);

  const authorization = req.headers.authorization || "";
  const token = /^Bearer ([^\s]+)$/i.exec(authorization)?.[1];
  if (!token) fail(401, "A valid bearer token is required.");

  const { payload } = await auth.api.verifyJWT({ body: { token } });
  const objectIdPattern = /^[a-f0-9]{24}$/i;
  if (!payload || !objectIdPattern.test(payload.sub) || !objectIdPattern.test(payload.sid)) {
    fail(401, "Invalid or expired authentication token.");
  }

  // A JWT can still be within its five-minute lifetime after the user logs out.
  // The backing session must also exist, belong to this user, and be unexpired.
  const userId = new ObjectId(payload.sub);
  const activeSession = await req.app.locals.db.collection("session").findOne({
    _id: new ObjectId(payload.sid),
    userId,
    expiresAt: { $gt: new Date() },
  });
  if (!activeSession) fail(401, "The session has ended.");

  req.identity = { userId };
  return next();
}

// Read the latest role and account status from MongoDB on every request.
// An admin's changes take effect even if the caller still holds an older token.
export async function loadUser(req, res, next) {
  const filter = req.identity.userId
    ? { _id: req.identity.userId }
    : { firebaseUid: req.identity.uid };

  req.user = await req.app.locals.db.collection("users").findOne(filter);
  if (!req.user) fail(403, "Register your KrishiHaat profile first.");
  if (req.user.disabled) fail(403, "This account is disabled.");

  // Better Auth stores the default role as "user". Order routes call it "buyer".
  if (req.user.role === "user") req.user.role = "buyer";
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) fail(403, "You do not have permission for this action.");
    next();
  };
}

export function requireVerifiedOperator(req, res, next) {
  // Older accounts use "verified". Current sign-ups use "isVerified".
  if (req.user.role !== "operator" || !(req.user.isVerified || req.user.verified)) {
    fail(403, "An admin must verify your operator account first.");
  }
  next();
}
