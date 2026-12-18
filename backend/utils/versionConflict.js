/**
 * Extracts baseVersion from body or query (including FormData strings) and checks optimistic locking.
 * Returns true if ok to proceed, or writes 409 VERSION_CONFLICT with current serverData and returns false.
 */
export function checkBaseVersion(doc, req, res, serverData) {
  const raw = req.body?.baseVersion ?? req.query?.baseVersion;
  if (raw === undefined || raw === null || raw === "") {
    return true;
  }

  const baseVersion = Number(raw);
  const currentVersion = Number(doc.version ?? 1);

  if (!Number.isFinite(baseVersion) || baseVersion !== currentVersion) {
    res.status(409).json({
      error: "This record was updated elsewhere on the server. Please review changes.",
      errorCode: "VERSION_CONFLICT",
      serverVersion: currentVersion,
      serverData,
    });
    return false;
  }

  return true;
}

export function bumpVersion(doc) {
  doc.version = Number(doc.version ?? 1) + 1;
}
