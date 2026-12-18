import Product from "../models/Product.js";

/**
 * Shared Product creation helper used by REST API and Telephone Assistant.
 */
export async function createFarmerProduct({
  farmerId,
  productData,
  images = [],
  source = "app",
  agmarkNumber = "",
}) {
  const cleanAgmark = typeof agmarkNumber === "string" ? agmarkNumber.trim() : "";
  const product = await Product.create({
    farmerId,
    ...productData,
    images,
    source: source === "voice_call" ? "voice_call" : "app",
    agmarkNumber: cleanAgmark,
    agmarkStatus: cleanAgmark ? "not_verified" : "none",
  });
  return product;
}
