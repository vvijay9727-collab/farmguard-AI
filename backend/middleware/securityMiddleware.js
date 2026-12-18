const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeValue(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      if (key.startsWith("$") || key.includes(".")) continue;
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  return value;
}

/**
 * Strips MongoDB operator injection keys (e.g. "$ne", "$gt", dotted paths) and prototype keys
 * from req.body, req.query, and req.params before controllers run.
 */
export function sanitizeNoSqlInput(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === "object") {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === "object") {
    req.params = sanitizeValue(req.params);
  }
  next();
}

/**
 * Central Express error handler: masks internal errors & stack traces in production.
 */
export function globalErrorHandler(err, _req, res, _next) {
  if (err?.message === "Origin not allowed by CORS") {
    return res.status(403).json({ error: "Origin not allowed by CORS policy." });
  }
  if (err?.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({ error: "Invalid JSON request body." });
  }

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    console.error("[ServerError]", err?.message || err);
  }

  const status =
    Number.isInteger(err?.status) && err.status >= 400 && err.status < 600
      ? err.status
      : 500;

  return res.status(status).json({
    error: status === 500 || isProd ? "Internal server error." : err?.message || "Request failed.",
  });
}
