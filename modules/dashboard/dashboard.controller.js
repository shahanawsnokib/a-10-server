import { summarizeDashboard } from "./dashboard.service.js";

export async function getDashboardStats(req, res) {
  res.json(await summarizeDashboard(req.app.locals.db, req.user));
}
