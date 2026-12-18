import { getUnitLabel } from "../services/productService";
import { ORDER_STATUS_META } from "../services/transactionService";

function applyTemplate(template, values) {
  return template.replace(/\{(\w+)\}/g, (_match, key) =>
    values[key] !== undefined && values[key] !== null ? String(values[key]) : ""
  );
}

/**
 * Renders a notification's text in the user's CURRENT active language
 * using type + params, falling back to stored notification.message if missing.
 */
export function formatNotificationText(notification, t) {
  if (!notification) return "";
  const { type, params = {}, message } = notification;

  let key = `notif_${type}`;
  if (type === "new_message") {
    const count = Number(params.messageCount || 1);
    key = count > 1 ? "notif_new_message_many" : "notif_new_message_one";
  } else if (type === "weather_alert") {
    key = `notif_weather_${params.warningType || "heavy_rain"}`;
  }

  const template = t(key);
  if (!template || template === key) {
    return message || "";
  }

  const statusMeta = params.status ? ORDER_STATUS_META[params.status] : null;
  const translatedStatus = statusMeta
    ? t(statusMeta.labelKey)
    : params.status || "";

  const translatedUnit = params.unit ? getUnitLabel(params.unit, t) : "";

  return applyTemplate(template, {
    product: params.productName || "",
    qty: params.quantity ?? "",
    unit: translatedUnit,
    price: params.price ?? "",
    count: params.messageCount ?? 1,
    crop: params.cropName || "",
    status: translatedStatus,
    location: params.locationName || "",
    value: params.value ?? "",
  });
}
