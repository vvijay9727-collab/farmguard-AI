import mongoose from "mongoose";
import Product, { ALLOWED_AVAILABILITY } from "../models/Product.js";
import Farm from "../models/Farm.js";
import Crop from "../models/Crop.js";
import { validateProductInput } from "../utils/productValidation.js";
import { ensureDatabaseReady, findOwnedDocument } from "../utils/ownership.js";
import { createFarmerProduct } from "../services/productDomainService.js";
import { bumpVersion, checkBaseVersion } from "../utils/versionConflict.js";
import {
  removeStoredImageUrls,
  removeUploadedFiles,
} from "../middleware/uploadMiddleware.js";
import {
  ensureThumbnailUrl,
  generateThumbnailForUpload,
} from "../utils/thumbnails.js";

const POPULATE_REFS = [
  { path: "farmId", select: "farmName location" },
  { path: "cropId", select: "cropName variety" },
];

function parseKeptImages(rawExisting) {
  if (rawExisting === undefined || rawExisting === null || rawExisting === "") {
    return null;
  }
  if (Array.isArray(rawExisting)) {
    return rawExisting.filter((item) => typeof item === "string");
  }
  if (typeof rawExisting === "string") {
    try {
      const parsed = JSON.parse(rawExisting);
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => typeof item === "string");
      }
    } catch {
      return [rawExisting];
    }
  }
  return [];
}

async function buildUploadedImageAssets(files = []) {
  const imageUrls = [];
  const imageDetails = [];
  for (const file of files) {
    const imageUrl = `/uploads/${file.filename}`;
    const thumbnailUrl = await generateThumbnailForUpload(file);
    imageUrls.push(imageUrl);
    imageDetails.push({ imageUrl, thumbnailUrl });
  }
  return { imageUrls, imageDetails };
}

async function enrichProductWithThumbnails(productJson) {
  const images = Array.isArray(productJson.images) ? productJson.images : [];
  const firstImage = images[0] || null;
  const thumbnailUrl = firstImage ? await ensureThumbnailUrl(firstImage) : null;
  return {
    ...productJson,
    imageUrl: firstImage,
    thumbnailUrl,
  };
}

function projectFields(obj, fieldsParam) {
  if (!fieldsParam || typeof fieldsParam !== "string") return obj;
  const allowed = new Set(
    fieldsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (allowed.size === 0) return obj;
  allowed.add("id");
  const out = {};
  for (const k of Object.keys(obj)) {
    if (allowed.has(k)) out[k] = obj[k];
  }
  return out;
}

export async function uploadStandaloneProductImages(req, res) {
  const uploadedFiles = req.files || [];
  if (!ensureDatabaseReady(res)) {
    removeUploadedFiles(uploadedFiles);
    return;
  }
  if (uploadedFiles.length === 0) {
    return res.status(400).json({ error: "No valid images uploaded." });
  }
  const { imageUrls, imageDetails } = await buildUploadedImageAssets(uploadedFiles);
  return res.status(201).json({
    images: imageUrls,
    imageUrl: imageDetails[0]?.imageUrl || null,
    thumbnailUrl: imageDetails[0]?.thumbnailUrl || null,
    assets: imageDetails,
  });
}

function parsePreUploadedUrls(raw) {
  const arr = parseKeptImages(raw);
  if (!arr) return [];
  return arr.filter(
    (item) => typeof item === "string" && /^\/uploads\/[a-zA-Z0-9._-]+$/.test(item)
  );
}

export async function createProduct(req, res) {
  const uploadedFiles = req.files || [];

  if (!ensureDatabaseReady(res)) {
    removeUploadedFiles(uploadedFiles);
    return;
  }

  const hasCropId =
    typeof req.body?.cropId === "string" &&
    mongoose.Types.ObjectId.isValid(req.body.cropId);

  const validation = validateProductInput(req.body, {
    partial: false,
    allowMissingFromCrop: hasCropId,
  });

  if (!validation.valid) {
    removeUploadedFiles(uploadedFiles);
    return res.status(400).json({
      error: validation.errors[0],
      errors: validation.errors,
    });
  }

  try {
    const productData = { ...validation.data };

    if (productData.farmId) {
      const ownedFarm = await findOwnedDocument(
        Farm,
        productData.farmId,
        req.user._id,
        res,
        "Farm"
      );
      if (!ownedFarm) {
        removeUploadedFiles(uploadedFiles);
        return;
      }
    }

    if (productData.cropId) {
      const ownedCrop = await findOwnedDocument(
        Crop,
        productData.cropId,
        req.user._id,
        res,
        "Crop"
      );
      if (!ownedCrop) {
        removeUploadedFiles(uploadedFiles);
        return;
      }
      // Prefill productName and harvestDate from the selected crop if omitted
      if (!productData.productName) {
        productData.productName = ownedCrop.cropName;
      }
      if (!productData.harvestDate) {
        productData.harvestDate = ownedCrop.expectedHarvestDate;
      }
    }

    if (!productData.productName || productData.productName.length < 2) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({ error: "Product name is required." });
    }
    if (!productData.harvestDate) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({ error: "Harvest date is required." });
    }

    const preUploaded = parsePreUploadedUrls(req.body?.uploadedImages);
    const { imageUrls } = await buildUploadedImageAssets(uploadedFiles);
    const images = [...preUploaded, ...imageUrls];
    if (images.length > 5) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        error: "You can upload a maximum of 5 images.",
      });
    }

    const product = await createFarmerProduct({
      farmerId: req.user._id,
      productData,
      images,
      source: req.body?.source === "voice_call" ? "voice_call" : "app",
      agmarkNumber: req.body?.agmarkNumber || "",
    });
    await product.populate(POPULATE_REFS);

    return res.status(201).json({
      product: await enrichProductWithThumbnails(product.toSafeJSON()),
    });
  } catch (err) {
    removeUploadedFiles(uploadedFiles);
    if (err.name === "ValidationError") {
      const msg = Object.values(err.errors)[0]?.message || "Invalid product data.";
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: "Could not create product listing." });
  }
}

export async function listMyProducts(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const products = await Product.find({ farmerId: req.user._id })
      .populate(POPULATE_REFS)
      .sort({ createdAt: -1 });

    const rawSafeProducts = products.map((p) => p.toSafeJSON());
    const lite = req.query.lite === "true" || req.query.lite === "1";
    const fieldsParam = req.query.fields;

    const enriched = await Promise.all(
      rawSafeProducts.map(async (item) => {
        const withThumb = await enrichProductWithThumbnails(item);
        if (lite) {
          return {
            id: withThumb.id,
            productName: withThumb.productName,
            category: withThumb.category,
            pricePerUnit: withThumb.pricePerUnit,
            unit: withThumb.unit,
            quantity: withThumb.quantity,
            location: withThumb.location,
            availability: withThumb.availability,
            thumbnailUrl: withThumb.thumbnailUrl,
            imageUrl: withThumb.imageUrl,
            images: withThumb.thumbnailUrl ? [withThumb.thumbnailUrl] : [],
            version: withThumb.version,
          };
        }
        return fieldsParam ? projectFields(withThumb, fieldsParam) : withThumb;
      })
    );

    const availableProducts = rawSafeProducts.filter(
      (p) => p.availability === "available"
    );

    const availableQuantityByUnit = {};
    for (const item of availableProducts) {
      availableQuantityByUnit[item.unit] =
        (availableQuantityByUnit[item.unit] || 0) + item.quantity;
    }

    return res.status(200).json({
      products: enriched,
      summary: {
        totalCount: rawSafeProducts.length,
        availableCount: availableProducts.length,
        availableQuantityByUnit,
      },
    });
  } catch {
    return res.status(500).json({ error: "Could not load your products." });
  }
}

export async function getMyProduct(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const product = await findOwnedDocument(
      Product,
      req.params.id,
      req.user._id,
      res,
      "Product",
      POPULATE_REFS
    );
    if (!product) return;

    return res.status(200).json({
      product: await enrichProductWithThumbnails(product.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not load product details." });
  }
}

export async function updateMyProduct(req, res) {
  const uploadedFiles = req.files || [];

  if (!ensureDatabaseReady(res)) {
    removeUploadedFiles(uploadedFiles);
    return;
  }

  try {
    const product = await findOwnedDocument(
      Product,
      req.params.id,
      req.user._id,
      res,
      "Product",
      POPULATE_REFS
    );
    if (!product) {
      removeUploadedFiles(uploadedFiles);
      return;
    }

    if (!checkBaseVersion(product, req, res, product.toSafeJSON())) {
      removeUploadedFiles(uploadedFiles);
      return;
    }

    const validation = validateProductInput(req.body, { partial: true });
    if (!validation.valid) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        error: validation.errors[0],
        errors: validation.errors,
      });
    }

    const updates = { ...validation.data };

    if (updates.farmId) {
      const ownedFarm = await findOwnedDocument(
        Farm,
        updates.farmId,
        req.user._id,
        res,
        "Farm"
      );
      if (!ownedFarm) {
        removeUploadedFiles(uploadedFiles);
        return;
      }
    }

    if (updates.cropId) {
      const ownedCrop = await findOwnedDocument(
        Crop,
        updates.cropId,
        req.user._id,
        res,
        "Crop"
      );
      if (!ownedCrop) {
        removeUploadedFiles(uploadedFiles);
        return;
      }
    }

    const parsedKept = parseKeptImages(req.body?.existingImages);
    const existingSet = new Set(product.images || []);
    const keptImages =
      parsedKept === null
        ? product.images || []
        : parsedKept.filter((img) => existingSet.has(img));

    const preUploaded = parsePreUploadedUrls(req.body?.uploadedImages);
    const { imageUrls } = await buildUploadedImageAssets(uploadedFiles);
    const newImages = [...preUploaded, ...imageUrls];
    const mergedImages = [...keptImages, ...newImages];

    if (mergedImages.length > 5) {
      removeUploadedFiles(uploadedFiles);
      return res.status(400).json({
        error: "You can have a maximum of 5 images per product.",
      });
    }

    const removedImages = (product.images || []).filter(
      (img) => !keptImages.includes(img)
    );

    Object.assign(product, updates);
    product.images = mergedImages;
    bumpVersion(product);
    await product.save();
    await product.populate(POPULATE_REFS);

    if (removedImages.length > 0) {
      removeStoredImageUrls(removedImages);
    }

    return res.status(200).json({
      product: await enrichProductWithThumbnails(product.toSafeJSON()),
    });
  } catch (err) {
    removeUploadedFiles(uploadedFiles);
    if (err.name === "ValidationError") {
      const msg = Object.values(err.errors)[0]?.message || "Invalid product data.";
      return res.status(400).json({ error: msg });
    }
    return res.status(500).json({ error: "Could not update product." });
  }
}

export async function updateProductQuantity(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const product = await findOwnedDocument(
      Product,
      req.params.id,
      req.user._id,
      res,
      "Product",
      POPULATE_REFS
    );
    if (!product) return;

    if (!checkBaseVersion(product, req, res, product.toSafeJSON())) {
      return;
    }

    const quantity = Number(req.body?.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ error: "Quantity must be greater than 0." });
    }

    product.quantity = quantity;
    bumpVersion(product);
    await product.save();
    await product.populate(POPULATE_REFS);

    return res.status(200).json({
      product: await enrichProductWithThumbnails(product.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not update product quantity." });
  }
}

export async function updateProductPrice(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const product = await findOwnedDocument(
      Product,
      req.params.id,
      req.user._id,
      res,
      "Product",
      POPULATE_REFS
    );
    if (!product) return;

    if (!checkBaseVersion(product, req, res, product.toSafeJSON())) {
      return;
    }

    const pricePerUnit = Number(req.body?.pricePerUnit);
    if (!Number.isFinite(pricePerUnit) || pricePerUnit <= 0) {
      return res.status(400).json({
        error: "Price per unit must be greater than 0.",
      });
    }

    product.pricePerUnit = pricePerUnit;
    bumpVersion(product);
    await product.save();
    await product.populate(POPULATE_REFS);

    return res.status(200).json({
      product: await enrichProductWithThumbnails(product.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not update product price." });
  }
}

export async function updateProductAvailability(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const product = await findOwnedDocument(
      Product,
      req.params.id,
      req.user._id,
      res,
      "Product",
      POPULATE_REFS
    );
    if (!product) return;

    if (!checkBaseVersion(product, req, res, product.toSafeJSON())) {
      return;
    }

    const availability =
      typeof req.body?.availability === "string"
        ? req.body.availability.trim().toLowerCase()
        : "";

    if (!ALLOWED_AVAILABILITY.includes(availability)) {
      return res.status(400).json({
        error: "Availability must be 'available', 'unavailable', or 'sold_out'.",
      });
    }

    product.availability = availability;
    bumpVersion(product);
    await product.save();
    await product.populate(POPULATE_REFS);

    return res.status(200).json({
      product: await enrichProductWithThumbnails(product.toSafeJSON()),
    });
  } catch {
    return res.status(500).json({ error: "Could not update availability." });
  }
}

export async function deleteMyProduct(req, res) {
  if (!ensureDatabaseReady(res)) return;

  try {
    const product = await findOwnedDocument(
      Product,
      req.params.id,
      req.user._id,
      res,
      "Product",
      POPULATE_REFS
    );
    if (!product) return;

    if (!checkBaseVersion(product, req, res, product.toSafeJSON())) {
      return;
    }

    const imagesToRemove = [...(product.images || [])];
    await product.deleteOne();
    removeStoredImageUrls(imagesToRemove);

    return res.status(200).json({
      deleted: true,
      id: product._id.toString(),
    });
  } catch {
    return res.status(500).json({ error: "Could not delete product." });
  }
}
