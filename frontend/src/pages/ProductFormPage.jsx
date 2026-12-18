import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Save,
  ShoppingBag,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import {
  listMyCrops,
  listMyFarms,
  toDateInputValue,
} from "../services/farmService";
import {
  CATEGORY_OPTIONS,
  UNIT_OPTIONS,
  createProduct,
  getMyProduct,
  updateProduct,
  updateProductPrice,
  updateProductQuantity,
} from "../services/productService";
import {
  compressImageBatch,
  formatBytes,
  isSupportedImageFile,
} from "../utils/imageCompressor";
import { BigButton } from "../components/BigButton";
import { apiUrl } from "../services/api";

const MAX_IMAGES = 5;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

export function ProductFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const { user } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [farms, setFarms] = useState([]);
  const [crops, setCrops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [quickStatus, setQuickStatus] = useState("");
  const [quickSaving, setQuickSaving] = useState(false);

  const [cropId, setCropId] = useState("");
  const [farmId, setFarmId] = useState("");
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("grains");
  const [variety, setVariety] = useState("");
  const [quality, setQuality] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("quintal");
  const [pricePerUnit, setPricePerUnit] = useState("");
  const [harvestDate, setHarvestDate] = useState("");
  const [location, setLocation] = useState(user?.location || "");
  const [description, setDescription] = useState("");
  const [baseVersion, setBaseVersion] = useState(null);

  // Images state: existing server paths + newly selected compressed File objects
  const [existingImages, setExistingImages] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [compressing, setCompressing] = useState(false);
  const [compressProgress, setCompressProgress] = useState({ done: 0, total: 0 });

  useEffect(() => {
    let active = true;

    async function loadFormData() {
      setLoading(true);
      setError("");
      try {
        const [farmList, cropList] = await Promise.all([
          listMyFarms(),
          listMyCrops(),
        ]);

        if (active) {
          setFarms(farmList);
          setCrops(cropList);
        }

        if (isEditing) {
          const product = await getMyProduct(id);
          if (active && product) {
            setCropId(product.cropId || "");
            setFarmId(product.farmId || "");
            setProductName(product.productName || "");
            setCategory(product.category || "grains");
            setVariety(product.variety || "");
            setQuality(product.quality || "");
            setQuantity(String(product.quantity ?? ""));
            setUnit(product.unit || "quintal");
            setPricePerUnit(String(product.pricePerUnit ?? ""));
            setHarvestDate(toDateInputValue(product.harvestDate));
            setLocation(product.location || "");
            setDescription(product.description || "");
            setExistingImages(product.images || []);
            setBaseVersion(product.version ?? 1);
          }
        } else if (active && farmList.length > 0 && !location) {
          setFarmId(farmList[0].id);
          setLocation(farmList[0].location);
        }
      } catch (err) {
        if (active) setError(err.message || t("errLoadProducts"));
      } finally {
        if (active) setLoading(false);
      }
    }

    loadFormData();
    return () => {
      active = false;
    };
  }, [id, isEditing, t]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      for (const item of newImages) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [newImages]);

  function handleCropSelect(nextCropId) {
    setCropId(nextCropId);
    if (!nextCropId) return;

    const selected = crops.find((c) => c.id === nextCropId);
    if (!selected) return;

    setProductName(selected.cropName || "");
    if (selected.variety) setVariety(selected.variety);
    if (selected.expectedHarvestDate) {
      setHarvestDate(toDateInputValue(selected.expectedHarvestDate));
    }
    if (selected.farmId) {
      setFarmId(selected.farmId);
      const matchedFarm = farms.find((f) => f.id === selected.farmId);
      if (matchedFarm?.location) {
        setLocation(matchedFarm.location);
      }
    }
  }

  function handleFarmSelect(nextFarmId) {
    setFarmId(nextFarmId);
    if (!nextFarmId) return;
    const matchedFarm = farms.find((f) => f.id === nextFarmId);
    if (matchedFarm?.location) {
      setLocation(matchedFarm.location);
    }
  }

  async function handleFileChange(event) {
    setError("");
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = "";

    if (selectedFiles.length === 0) return;

    const remainingSlots = MAX_IMAGES - existingImages.length - newImages.length;
    if (selectedFiles.length > remainingSlots) {
      setError(t("errMaxImages"));
      return;
    }

    for (const file of selectedFiles) {
      if (!isSupportedImageFile(file)) {
        setError(t("errInvalidImageFile"));
        return;
      }
    }

    setCompressing(true);
    setCompressProgress({ done: 0, total: selectedFiles.length });
    try {
      const compressed = await compressImageBatch(
        selectedFiles,
        (done, total) => setCompressProgress({ done, total })
      );

      for (const item of compressed) {
        if (item.compressedSize > MAX_UPLOAD_BYTES) {
          setError(t("errImageSizeAfterCompress"));
          return;
        }
      }

      const nextItems = compressed.map((item) => ({
        file: item.file,
        originalSize: item.originalSize,
        compressedSize: item.compressedSize,
        previewUrl: URL.createObjectURL(item.file),
      }));

      setNewImages((prev) => [...prev, ...nextItems]);
    } catch {
      setError(t("errInvalidImageFile"));
    } finally {
      setCompressing(false);
    }
  }

  function removeExistingImage(pathToRemove) {
    setExistingImages((prev) => prev.filter((item) => item !== pathToRemove));
  }

  function removeNewImage(indexToRemove) {
    setNewImages((prev) => {
      const target = prev[indexToRemove];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== indexToRemove);
    });
  }

  async function handleQuickQuantity() {
    setError("");
    setQuickStatus("");
    const num = Number(quantity);
    if (!Number.isFinite(num) || num <= 0) {
      setError(t("errProductQuantity"));
      return;
    }

    setQuickSaving(true);
    try {
      const updated = await updateProductQuantity(id, num, {
        baseVersion,
        displayLabel: productName,
      });
      if (updated?.version) setBaseVersion(updated.version);
      setQuickStatus(
        updated?._queuedOffline
          ? t("offlineFormQueuedMsg")
          : t("quantityUpdatedMsg")
      );
    } catch (err) {
      setError(err.message || t("errSaveProduct"));
    } finally {
      setQuickSaving(false);
    }
  }

  async function handleQuickPrice() {
    setError("");
    setQuickStatus("");
    const num = Number(pricePerUnit);
    if (!Number.isFinite(num) || num <= 0) {
      setError(t("errProductPrice"));
      return;
    }

    setQuickSaving(true);
    try {
      const updated = await updateProductPrice(id, num, {
        baseVersion,
        displayLabel: productName,
      });
      if (updated?.version) setBaseVersion(updated.version);
      setQuickStatus(
        updated?._queuedOffline
          ? t("offlineFormQueuedMsg")
          : t("priceUpdatedMsg")
      );
    } catch (err) {
      setError(err.message || t("errSaveProduct"));
    } finally {
      setQuickSaving(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setQuickStatus("");

    if (productName.trim().length < 2) {
      setError(t("errProductName"));
      return;
    }
    const numQuantity = Number(quantity);
    if (!Number.isFinite(numQuantity) || numQuantity <= 0) {
      setError(t("errProductQuantity"));
      return;
    }
    const numPrice = Number(pricePerUnit);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setError(t("errProductPrice"));
      return;
    }
    if (!harvestDate) {
      setError(t("errProductHarvestDate"));
      return;
    }
    if (location.trim().length < 2) {
      setError(t("errProductLocation"));
      return;
    }
    if (description.trim().length > 600) {
      setError(t("errProductDescription"));
      return;
    }

    const formData = new FormData();
    formData.append("productName", productName.trim());
    formData.append("category", category);
    formData.append("variety", variety.trim());
    formData.append("quality", quality.trim());
    formData.append("quantity", String(numQuantity));
    formData.append("unit", unit);
    formData.append("pricePerUnit", String(numPrice));
    formData.append("harvestDate", harvestDate);
    formData.append("location", location.trim());
    formData.append("description", description.trim());
    formData.append("farmId", farmId || "");
    formData.append("cropId", cropId || "");

    if (isEditing) {
      formData.append("existingImages", JSON.stringify(existingImages));
      if (baseVersion !== null) {
        formData.append("baseVersion", String(baseVersion));
      }
    }

    for (const item of newImages) {
      formData.append("images", item.file);
    }

    setSaving(true);
    try {
      const saved = isEditing
        ? await updateProduct(id, formData, { baseVersion })
        : await createProduct(formData);

      if (saved?._queuedOffline) {
        const msg = saved._storageNearlyFull
          ? `${t("offlineFormQueuedMsg")} ${t("offlineStorageNearlyFull")}`
          : t("offlineFormQueuedMsg");
        try {
          window.sessionStorage.setItem("fg_product_flash", msg);
        } catch {
          // Ignore storage error
        }
      }
      navigate("/farmer/products", { replace: true });
    } catch (err) {
      setError(err.message || t("errSaveProduct"));
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none";

  const totalPhotoCount = existingImages.length + newImages.length;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/farmer/products")}
      >
        {t("backButton")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6 sm:p-8">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <ShoppingBag className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
            {isEditing ? t("editProductTitle") : t("addProductTitle")}
          </h1>
        </div>

        {loading ? (
          <p className="mt-6 text-lg font-bold text-green-950">
            {t("loadingProducts")}
          </p>
        ) : (
          <>
            {quickStatus && (
              <div
                role="status"
                className="mt-5 flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-white px-4 py-3 text-base font-bold text-green-950"
              >
                <CheckCircle2
                  className="h-5 w-5 shrink-0 text-green-700"
                  aria-hidden="true"
                />
                <span>{quickStatus}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
              >
                {error}
              </div>
            )}

            {isEditing && (
              <div className="mt-6 rounded-2xl border-2 border-green-300 bg-white p-4">
                <h2 className="text-lg font-extrabold text-green-950">
                  {t("quickUpdateTitle")}
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <BigButton
                    variant="secondary"
                    disabled={quickSaving}
                    onClick={handleQuickQuantity}
                    fullWidth
                  >
                    {t("quickUpdateQuantityButton")}
                  </BigButton>
                  <BigButton
                    variant="secondary"
                    disabled={quickSaving}
                    onClick={handleQuickPrice}
                    fullWidth
                  >
                    {t("quickUpdatePriceButton")}
                  </BigButton>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {!isEditing && crops.length > 0 && (
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("pickFromMyCropsLabel")}
                  </label>
                  <select
                    value={cropId}
                    onChange={(e) => handleCropSelect(e.target.value)}
                    className={inputClass}
                  >
                    <option value="">{t("noCropSelectedOption")}</option>
                    {crops.map((crop) => (
                      <option key={crop.id} value={crop.id}>
                        {crop.cropName}
                        {crop.variety ? ` (${crop.variety})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("productNameLabel")}
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder={t("productNamePlaceholder")}
                  className={inputClass}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productCategoryLabel")}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={inputClass}
                  >
                    {CATEGORY_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {t(item.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productVarietyLabel")}
                  </label>
                  <input
                    type="text"
                    value={variety}
                    onChange={(e) => setVariety(e.target.value)}
                    placeholder={t("productVarietyPlaceholder")}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productQuantityLabel")}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder={t("productQuantityPlaceholder")}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productUnitLabel")}
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className={inputClass}
                  >
                    {UNIT_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {t(item.labelKey)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productPriceLabel")}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={pricePerUnit}
                    onChange={(e) => setPricePerUnit(e.target.value)}
                    placeholder={t("productPricePlaceholder")}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productQualityLabel")}
                  </label>
                  <input
                    type="text"
                    value={quality}
                    onChange={(e) => setQuality(e.target.value)}
                    placeholder={t("productQualityPlaceholder")}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("productHarvestDateLabel")}
                  </label>
                  <input
                    type="date"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {farms.length > 0 && (
                  <div>
                    <label className="block text-base font-bold text-green-950">
                      {t("productFarmLabel")}
                    </label>
                    <select
                      value={farmId}
                      onChange={(e) => handleFarmSelect(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">{t("cropNoFarmOption")}</option>
                      {farms.map((farm) => (
                        <option key={farm.id} value={farm.id}>
                          {farm.farmName} — {farm.location}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("productLocationLabel")}
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={t("productLocationPlaceholder")}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("productDescriptionLabel")}
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("productDescriptionPlaceholder")}
                  className={inputClass}
                />
              </div>

              {/* Photo Upload + Compression Progress + Previews */}
              <div className="rounded-2xl border-2 border-green-200 bg-white p-4">
                <label className="block text-base font-bold text-green-950">
                  {t("productPhotosLabel")}
                </label>

                {totalPhotoCount < MAX_IMAGES && (
                  <label className="mt-3 inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-2xl border-2 border-green-700 bg-green-50 px-5 py-2.5 text-base font-bold text-green-950 hover:bg-green-100">
                    <Camera className="h-5 w-5" aria-hidden="true" />
                    <span>{t("choosePhotosButton")}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                )}

                {compressing && (
                  <p className="mt-3 text-sm font-bold text-green-800">
                    {t("compressingImagesMsg")} ({compressProgress.done}/
                    {compressProgress.total})
                  </p>
                )}

                {totalPhotoCount > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {existingImages.map((imgPath) => (
                      <div
                        key={imgPath}
                        className="relative overflow-hidden rounded-2xl border border-green-200 bg-green-50"
                      >
                        <img
                          src={apiUrl(imgPath)}
                          alt={productName}
                          className="h-28 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeExistingImage(imgPath)}
                          aria-label={t("removePhotoLabel")}
                          className="absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-red-700 text-white shadow"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}

                    {newImages.map((item, index) => (
                      <div
                        key={`${item.file.name}-${index}`}
                        className="relative overflow-hidden rounded-2xl border border-green-200 bg-green-50"
                      >
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-28 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeNewImage(index)}
                          aria-label={t("removePhotoLabel")}
                          className="absolute top-2 right-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-red-700 text-white shadow"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <div className="bg-green-900/90 px-2 py-1 text-xs font-semibold text-white">
                          {t("compressionSavingsPrefix")}:{" "}
                          {formatBytes(item.originalSize)} →{" "}
                          {formatBytes(item.compressedSize)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <BigButton
                  type="submit"
                  icon={Save}
                  disabled={saving || compressing}
                  fullWidth
                >
                  {saving
                    ? t("pleaseWait")
                    : isEditing
                      ? t("updateProductButton")
                      : t("saveProductButton")}
                </BigButton>

                <BigButton
                  variant="secondary"
                  onClick={() => navigate("/farmer/products")}
                  fullWidth
                >
                  {t("cancelButton")}
                </BigButton>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
