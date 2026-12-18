import mongoose from "mongoose";
import Product from "../models/Product.js";
import { ensureDatabaseReady } from "../utils/ownership.js";
import { ensureThumbnailUrl } from "../utils/thumbnails.js";
import {
  escapeRegex,
  validateCompareIdsQuery,
  validateMarketplaceListQuery,
} from "../utils/marketplaceValidation.js";

const SORT_MAP = {
  lowestPrice: { pricePerUnit: 1, createdAt: -1 },
  highestPrice: { pricePerUnit: -1, createdAt: -1 },
  newest: { createdAt: -1 },
};

/**
 * Serialize only public card fields — never expose description, phone, email, or passwordHash.
 */
async function toMarketplaceCardJSON(product) {
  const farmer =
    product.farmerId && typeof product.farmerId === "object"
      ? {
          id: product.farmerId._id.toString(),
          name: product.farmerId.name,
        }
      : { id: null, name: "" };

  const firstImage =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images[0]
      : null;
  const thumbnailUrl = firstImage ? await ensureThumbnailUrl(firstImage) : null;

  return {
    id: product._id.toString(),
    productName: product.productName,
    firstImage,
    imageUrl: firstImage,
    thumbnailUrl,
    category: product.category,
    variety: product.variety || "",
    pricePerUnit: product.pricePerUnit,
    unit: product.unit,
    quantity: product.quantity,
    quality: product.quality || "",
    location: product.location,
    harvestDate: product.harvestDate,
    availability: product.availability,
    source: product.source || "app",
    agmarkNumber: product.agmarkNumber || "",
    agmarkStatus: product.agmarkStatus || "none",
    farmer,
  };
}

function toMarketplaceDetailJSON(product, activeListingsCount) {
  const farmer =
    product.farmerId && typeof product.farmerId === "object"
      ? {
          id: product.farmerId._id.toString(),
          name: product.farmerId.name,
          location: product.farmerId.location,
          activeListingsCount,
        }
      : { id: null, name: "", location: "", activeListingsCount: 0 };

  return {
    id: product._id.toString(),
    productName: product.productName,
    category: product.category,
    variety: product.variety || "",
    description: product.description || "",
    images: Array.isArray(product.images) ? product.images : [],
    pricePerUnit: product.pricePerUnit,
    unit: product.unit,
    quantity: product.quantity,
    quality: product.quality || "",
    harvestDate: product.harvestDate,
    location: product.location,
    availability: product.availability,
    source: product.source || "app",
    agmarkNumber: product.agmarkNumber || "",
    agmarkStatus: product.agmarkStatus || "none",
    createdAt: product.createdAt,
    farmer,
  };
}

function toCompareJSON(product) {
  const farmer =
    product.farmerId && typeof product.farmerId === "object"
      ? {
          id: product.farmerId._id.toString(),
          name: product.farmerId.name,
          location: product.farmerId.location,
        }
      : { id: null, name: "", location: "" };

  return {
    id: product._id.toString(),
    productName: product.productName,
    firstImage:
      Array.isArray(product.images) && product.images.length > 0
        ? product.images[0]
        : null,
    category: product.category,
    variety: product.variety || "",
    pricePerUnit: product.pricePerUnit,
    unit: product.unit,
    quantity: product.quantity,
    quality: product.quality || "",
    location: product.location,
    harvestDate: product.harvestDate,
    availability: product.availability,
    source: product.source || "app",
    agmarkNumber: product.agmarkNumber || "",
    agmarkStatus: product.agmarkStatus || "none",
    farmer,
  };
}

export async function listMarketplaceProducts(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateMarketplaceListQuery(req.query);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const {
    search,
    category,
    location,
    minPrice,
    maxPrice,
    minQuantity,
    sort,
    page,
    limit,
  } = validation.data;

  try {
    const filter = {
      availability: "available",
      quantity: { $gt: 0 },
    };

    if (search) {
      filter.productName = new RegExp(escapeRegex(search), "i");
    }

    if (category) {
      filter.category = category;
    }

    if (location) {
      filter.location = new RegExp(escapeRegex(location), "i");
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.pricePerUnit = {};
      if (minPrice !== undefined) filter.pricePerUnit.$gte = minPrice;
      if (maxPrice !== undefined) filter.pricePerUnit.$lte = maxPrice;
    }

    if (minQuantity !== undefined && minQuantity > 0) {
      filter.quantity = { $gt: 0, $gte: minQuantity };
    }

    const totalItems = await Product.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const safePage = Math.min(page, totalPages);
    const skip = (safePage - 1) * limit;

    const products = await Product.find(filter)
      .select(
        "productName category variety images pricePerUnit unit quantity quality location harvestDate availability source agmarkNumber agmarkStatus farmerId createdAt"
      )
      .populate({ path: "farmerId", select: "name" })
      .sort(SORT_MAP[sort])
      .skip(skip)
      .limit(limit);

    const lite = req.query.lite === "true" || req.query.lite === "1";
    const fieldsParam = typeof req.query.fields === "string" ? req.query.fields : "";
    const requestedFields = fieldsParam
      ? new Set(
          fieldsParam
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .concat(["id"])
        )
      : null;

    const mapped = await Promise.all(
      products.map(async (p) => {
        const card = await toMarketplaceCardJSON(p);
        if (lite) {
          return {
            id: card.id,
            productName: card.productName,
            thumbnailUrl: card.thumbnailUrl,
            imageUrl: card.imageUrl,
            category: card.category,
            pricePerUnit: card.pricePerUnit,
            unit: card.unit,
            quantity: card.quantity,
            location: card.location,
            source: card.source,
            agmarkNumber: card.agmarkNumber,
            agmarkStatus: card.agmarkStatus,
            farmer: card.farmer,
          };
        }
        if (requestedFields) {
          const subset = {};
          for (const key of Object.keys(card)) {
            if (requestedFields.has(key)) subset[key] = card[key];
          }
          return subset;
        }
        return card;
      })
    );

    return res.status(200).json({
      products: mapped,
      pagination: {
        page: safePage,
        limit,
        totalItems,
        totalPages,
      },
    });
  } catch {
    return res.status(500).json({ error: "Could not load marketplace products." });
  }
}

export async function getMarketplaceProduct(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(404).json({ error: "Product not found." });
  }

  try {
    const product = await Product.findOne({
      _id: id,
      availability: "available",
      quantity: { $gt: 0 },
    })
      .select(
        "productName category variety description images pricePerUnit unit quantity quality harvestDate location availability createdAt farmerId"
      )
      .populate({ path: "farmerId", select: "name location" });

    if (!product || !product.farmerId) {
      return res.status(404).json({ error: "Product is not available." });
    }

    const activeListingsCount = await Product.countDocuments({
      farmerId: product.farmerId._id,
      availability: "available",
      quantity: { $gt: 0 },
    });

    return res.status(200).json({
      product: toMarketplaceDetailJSON(product, activeListingsCount),
    });
  } catch {
    return res.status(500).json({ error: "Could not load product details." });
  }
}

export async function compareMarketplaceProducts(req, res) {
  if (!ensureDatabaseReady(res)) return;

  const validation = validateCompareIdsQuery(req.query);
  if (!validation.valid) {
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  const { ids } = validation;

  try {
    const found = await Product.find({
      _id: { $in: ids },
      availability: "available",
      quantity: { $gt: 0 },
    })
      .select(
        "productName category variety images pricePerUnit unit quantity quality location harvestDate availability farmerId"
      )
      .populate({ path: "farmerId", select: "name location" });

    const byId = new Map(found.map((item) => [item._id.toString(), item]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

    if (ordered.length < 2) {
      return res.status(404).json({
        error: "At least 2 available products are required to compare.",
      });
    }

    return res.status(200).json({
      products: ordered.map(toCompareJSON),
    });
  } catch {
    return res.status(500).json({ error: "Could not compare selected products." });
  }
}
