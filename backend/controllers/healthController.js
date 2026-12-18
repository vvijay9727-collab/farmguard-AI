import { getDatabaseStatus } from "../config/db.js";

/**
 * Return server and database health information without faking connection state.
 */
export function getHealth(_req, res) {
  res.status(200).json({
    status: "ok",
    service: "FarmGuard AI Backend",
    database: getDatabaseStatus(),
    timestamp: new Date().toISOString(),
  });
}
