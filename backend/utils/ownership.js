import mongoose from "mongoose";

export function ensureDatabaseReady(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({
      error: "Database is not connected. Please verify MongoDB is running.",
    });
    return false;
  }
  return true;
}

/**
 * Find a document by ID and verify it belongs to the authenticated farmer.
 * Sends 404 when missing/invalid ID and 403 when owned by another user.
 */
export async function findOwnedDocument(Model, id, farmerId, res, label, populateField) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(404).json({ error: `${label} not found.` });
    return null;
  }

  let query = Model.findById(id);
  if (populateField) {
    query = query.populate(populateField);
  }
  const doc = await query;

  if (!doc) {
    res.status(404).json({ error: `${label} not found.` });
    return null;
  }

  if (doc.farmerId.toString() !== farmerId.toString()) {
    res.status(403).json({
      error: `You do not have permission to access this ${label.toLowerCase()}.`,
    });
    return null;
  }

  return doc;
}
