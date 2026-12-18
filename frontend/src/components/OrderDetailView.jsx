import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Lock,
  MapPin,
  Phone,
  Truck,
  XCircle,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { getUnitLabel } from "../services/productService";
import {
  FORWARD_ORDER_STEPS,
  ORDER_STATUS_META,
  cancelOrder,
  confirmCollectionDetails,
  getOrderById,
  markOrderPaymentByFarmer,
  proposeCollectionDetails,
  updateOrderContactConsent,
  updateOrderStatus,
} from "../services/transactionService";
import { BigButton } from "./BigButton";
import { ChatPanel } from "./ChatPanel";

const METHOD_LABEL_KEYS = {
  buyer_pickup: "methodBuyerPickup",
  farmer_delivery: "methodFarmerDelivery",
  other: "methodOther",
};

function toDateTimeLocalValue(dateValue) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDateTimeDisplay(dateValue, language) {
  if (!dateValue) return "";
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";
  const localeMap = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
  return date.toLocaleString(localeMap[language] || "en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function OrderDetailView({ role }) {
  const { id } = useParams();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // "cancel" | "paid" | null

  // Collection / delivery form state
  const [showCollectionForm, setShowCollectionForm] = useState(false);
  const [collectionMethod, setCollectionMethod] = useState("buyer_pickup");
  const [collectionDateTime, setCollectionDateTime] = useState("");
  const [collectionPlace, setCollectionPlace] = useState("");
  const [collectionNotes, setCollectionNotes] = useState("");

  const listPath = role === "farmer" ? "/farmer/orders" : "/buyer/orders";

  function syncCollectionFields(orderDoc) {
    const cd = orderDoc?.collectionDetails;
    if (cd?.proposedBy) {
      setCollectionMethod(cd.method || "buyer_pickup");
      setCollectionDateTime(toDateTimeLocalValue(cd.scheduledAt));
      setCollectionPlace(cd.place || "");
      setCollectionNotes(cd.notes || "");
    } else {
      setCollectionMethod("buyer_pickup");
      setCollectionDateTime("");
      setCollectionPlace(orderDoc?.product?.location || orderDoc?.farmer?.location || "");
      setCollectionNotes("");
    }
  }

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const doc = await getOrderById(id);
        if (active && doc) {
          setOrder(doc);
          syncCollectionFields(doc);
        }
      } catch (err) {
        if (active) setError(err.message || t("errLoadOrders"));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, t]);

  async function handleMoveStatus(nextStatus) {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await updateOrderStatus(order.id, nextStatus);
      setOrder(updated);
      setStatusMessage(t("orderStatusUpdatedMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errOrderAction")
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelOrder() {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await cancelOrder(order.id);
      setOrder(updated);
      setConfirmAction(null);
      setStatusMessage(t("orderCancelledMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errOrderAction")
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkPaid() {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await markOrderPaymentByFarmer(order.id);
      setOrder(updated);
      setConfirmAction(null);
      setStatusMessage(t("paymentMarkedSuccess"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errOrderAction")
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleTogglePhoneSharing() {
    const currentMyShared =
      role === "farmer"
        ? Boolean(order.contactConsent?.farmerShared)
        : Boolean(order.contactConsent?.buyerShared);

    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await updateOrderContactConsent(
        order.id,
        !currentMyShared
      );
      setOrder(updated);
      setStatusMessage(t("contactConsentSavedMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errOrderAction")
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleProposeCollection(event) {
    event.preventDefault();
    setError("");
    setStatusMessage("");

    if (!collectionDateTime) {
      setError(t("errCollectionDateTime"));
      return;
    }
    if (collectionPlace.trim().length < 2) {
      setError(t("errCollectionPlace"));
      return;
    }

    setBusy(true);
    try {
      const updated = await proposeCollectionDetails(order.id, {
        method: collectionMethod,
        scheduledAt: new Date(collectionDateTime).toISOString(),
        place: collectionPlace.trim(),
        notes: collectionNotes.trim(),
      });
      setOrder(updated);
      syncCollectionFields(updated);
      setShowCollectionForm(false);
      setStatusMessage(t("collectionSavedMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errOrderAction")
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmCollection() {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await confirmCollectionDetails(order.id);
      setOrder(updated);
      syncCollectionFields(updated);
      setStatusMessage(t("collectionConfirmedMsg"));
    } catch (err) {
      setError(err.message || t("errOrderAction"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate(listPath)}
        >
          {t("backButton")}
        </BigButton>
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingOrders")}
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-6">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate(listPath)}
        >
          {t("backButton")}
        </BigButton>
        <div
          role="alert"
          className="rounded-3xl border-2 border-red-400 bg-red-50 p-6 text-center text-lg font-bold text-red-900"
        >
          {error || t("errLoadOrders")}
        </div>
      </div>
    );
  }

  const statusMeta =
    ORDER_STATUS_META[order.status] || ORDER_STATUS_META.accepted;
  const unitLabel = getUnitLabel(order.unit, t);
  const currentStepIdx = FORWARD_ORDER_STEPS.indexOf(order.status);
  const nextStatuses =
    order.status !== "cancelled" &&
    order.status !== "completed" &&
    currentStepIdx >= 0
      ? FORWARD_ORDER_STEPS.slice(currentStepIdx + 1)
      : [];

  const isPaid = order.paymentStatus === "marked_paid_by_farmer";
  const canCancel =
    order.status !== "completed" && order.status !== "cancelled";
  const isOrderActive =
    order.status !== "completed" && order.status !== "cancelled";

  const myShared =
    role === "farmer"
      ? Boolean(order.contactConsent?.farmerShared)
      : Boolean(order.contactConsent?.buyerShared);
  const otherShared =
    role === "farmer"
      ? Boolean(order.contactConsent?.buyerShared)
      : Boolean(order.contactConsent?.farmerShared);
  const otherPhone =
    role === "farmer" ? order.buyer?.mobile : order.farmer?.mobile;

  const cd = order.collectionDetails || {};
  const canConfirmCollection =
    isOrderActive &&
    Boolean(cd.proposedBy) &&
    cd.proposedBy !== role &&
    !cd.confirmedBy;

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 focus:border-green-700 focus:outline-none";

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate(listPath)}
      >
        {t("backButton")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-sm font-bold text-green-900">
              {t("orderDetailTitle")}
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-green-950 sm:text-3xl">
              {order.productName}
            </h1>
          </div>
          <span
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${statusMeta.badgeClass}`}
          >
            {t(statusMeta.labelKey)}
          </span>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-green-200 bg-white p-4">
            <span className="block text-xs font-bold text-slate-600">
              {t("productQuantityLabel")}
            </span>
            <span className="mt-1 block text-xl font-extrabold text-green-950">
              {order.quantity} {unitLabel}
            </span>
          </div>

          <div className="rounded-2xl border border-green-200 bg-white p-4">
            <span className="block text-xs font-bold text-slate-600">
              {t("agreedPriceLabel")}
            </span>
            <span className="mt-1 block text-xl font-extrabold text-green-950">
              {t("rupeePerUnitPrefix")}
              {order.agreedPricePerUnit} {t("perUnitWord")} {unitLabel}
            </span>
          </div>

          <div className="rounded-2xl border border-green-300 bg-white p-4">
            <span className="block text-xs font-bold text-slate-600">
              {t("totalAmountLabel")}
            </span>
            <span className="mt-1 block text-xl font-extrabold text-green-950">
              {t("rupeePerUnitPrefix")}
              {order.totalAmount}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-4 text-sm font-bold text-green-950">
          <span>
            {t("farmerByLabel")}: {order.farmer?.name} ({order.farmer?.location})
          </span>
          <span>
            {t("buyerLabel")}: {order.buyer?.name} ({order.buyer?.location})
          </span>
        </div>

        {order.status === "cancelled" && order.cancelledBy && (
          <p className="mt-3 text-sm font-bold text-red-900">
            {t("cancelledByLabel")}:{" "}
            {order.cancelledBy === "farmer" ? t("farmerByLabel") : t("buyerLabel")}
          </p>
        )}
      </section>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-700" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {error}
        </div>
      )}

      {/* Per-Order Phone Sharing Consent */}
      <section className="rounded-3xl border-2 border-green-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-3">
          <Phone className="h-6 w-6 text-green-700" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-green-950">
            {t("contactSharingTitle")}
          </h2>
        </div>

        <p className="text-sm font-medium text-slate-700">
          {t("contactSharingExplain")}
        </p>

        <button
          type="button"
          role="switch"
          aria-checked={myShared}
          disabled={busy}
          onClick={handleTogglePhoneSharing}
          className={[
            "flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border-2 px-4 py-3.5 text-left font-bold transition",
            myShared
              ? "border-green-700 bg-green-700 text-white"
              : "border-green-300 bg-green-50 text-green-950 hover:bg-green-100",
          ].join(" ")}
        >
          <span className="text-base">{t("contactSharingToggleLabel")}</span>
          <span className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-green-950">
            {myShared ? "ON" : "OFF"}
          </span>
        </button>

        <div className="rounded-2xl border border-green-200 bg-green-50 p-4">
          <p className="text-xs font-bold text-slate-600">
            {t("otherPartyPhoneLabel")}
          </p>
          {otherShared && otherPhone ? (
            <p className="mt-1 flex items-center gap-2 text-xl font-extrabold text-green-950">
              <Phone className="h-5 w-5 text-green-700" aria-hidden="true" />
              <span>{otherPhone}</span>
            </p>
          ) : (
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-700">
              <Lock className="h-4 w-4 text-green-700" aria-hidden="true" />
              <span>{t("otherPartyPhoneHidden")}</span>
            </p>
          )}
        </div>
      </section>

      {/* Collection or Delivery Details */}
      <section className="rounded-3xl border-2 border-green-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Truck className="h-6 w-6 text-green-700" aria-hidden="true" />
            <h2 className="text-xl font-extrabold text-green-950">
              {t("collectionSectionTitle")}
            </h2>
          </div>

          {isOrderActive && cd.proposedBy && !showCollectionForm && (
            <BigButton
              variant="secondary"
              icon={Edit3}
              onClick={() => setShowCollectionForm(true)}
            >
              {t("editCollectionButton")}
            </BigButton>
          )}
        </div>

        {cd.proposedBy && !showCollectionForm && (
          <div className="space-y-2 rounded-2xl border border-green-200 bg-green-50 p-4 text-base text-slate-900">
            <p className="font-extrabold text-green-950">
              {t("collectionMethodLabel")}:{" "}
              {t(METHOD_LABEL_KEYS[cd.method] || "methodOther")}
            </p>
            <p className="flex items-center gap-2 font-medium">
              <Calendar className="h-4 w-4 text-green-700" aria-hidden="true" />
              <span>
                {t("collectionDateTimeLabel")}:{" "}
                {formatDateTimeDisplay(cd.scheduledAt, language)}
              </span>
            </p>
            <p className="flex items-center gap-2 font-medium">
              <MapPin className="h-4 w-4 text-green-700" aria-hidden="true" />
              <span>
                {t("collectionPlaceLabel")}: {cd.place}
              </span>
            </p>
            {cd.notes && (
              <p className="text-sm text-slate-700">
                {t("collectionNotesLabel")}: {cd.notes}
              </p>
            )}
            <div className="pt-2 text-xs font-bold text-green-900">
              <span>
                {t("collectionProposedByLabel")}:{" "}
                {cd.proposedBy === "farmer"
                  ? t("farmerByLabel")
                  : t("buyerLabel")}
              </span>
              {cd.confirmedBy && (
                <span className="ml-4 text-green-800">
                  • {t("collectionConfirmedLabel")}:{" "}
                  {cd.confirmedBy === "farmer"
                    ? t("farmerByLabel")
                    : t("buyerLabel")}
                </span>
              )}
            </div>
          </div>
        )}

        {cd.proposedBy === role && !cd.confirmedBy && isOrderActive && (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-950">
            {t("collectionWaitingConfirmMsg")}
          </p>
        )}

        {canConfirmCollection && (
          <BigButton
            icon={Check}
            disabled={busy}
            onClick={handleConfirmCollection}
            fullWidth
          >
            {busy ? t("pleaseWait") : t("confirmCollectionButton")}
          </BigButton>
        )}

        {isOrderActive && (!cd.proposedBy || showCollectionForm) && (
          <form onSubmit={handleProposeCollection} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("collectionMethodLabel")}
                </label>
                <select
                  value={collectionMethod}
                  onChange={(e) => setCollectionMethod(e.target.value)}
                  className={inputClass}
                >
                  <option value="buyer_pickup">{t("methodBuyerPickup")}</option>
                  <option value="farmer_delivery">
                    {t("methodFarmerDelivery")}
                  </option>
                  <option value="other">{t("methodOther")}</option>
                </select>
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("collectionDateTimeLabel")}
                </label>
                <input
                  type="datetime-local"
                  value={collectionDateTime}
                  onChange={(e) => setCollectionDateTime(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-base font-bold text-green-950">
                {t("collectionPlaceLabel")}
              </label>
              <input
                type="text"
                value={collectionPlace}
                onChange={(e) => setCollectionPlace(e.target.value)}
                placeholder={t("collectionPlacePlaceholder")}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-base font-bold text-green-950">
                {t("collectionNotesLabel")}
              </label>
              <input
                type="text"
                value={collectionNotes}
                onChange={(e) => setCollectionNotes(e.target.value)}
                placeholder={t("collectionNotesPlaceholder")}
                className={inputClass}
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <BigButton type="submit" disabled={busy}>
                {busy ? t("pleaseWait") : t("proposeCollectionButton")}
              </BigButton>
              {cd.proposedBy && (
                <BigButton
                  variant="secondary"
                  onClick={() => setShowCollectionForm(false)}
                >
                  {t("cancelButton")}
                </BigButton>
              )}
            </div>
          </form>
        )}
      </section>

      {/* Honest Direct / Offline Payment Box */}
      <section className="rounded-3xl border-2 border-green-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <Banknote className="h-6 w-6 text-green-700" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-green-950">
            {t("paymentStatusLabel")}
          </h2>
        </div>

        <p className="mt-2 text-base font-semibold text-green-900">
          {t("directPaymentArrangementNotice")}
        </p>

        <div className="mt-4 rounded-2xl border border-green-200 bg-green-50 p-4">
          <p className="text-sm font-bold text-slate-600">
            {t("paymentMethodLabel")}: {t("paymentOfflineLabel")}
          </p>
          <p className="mt-1 text-lg font-extrabold text-green-950">
            {isPaid ? t("paymentMarkedPaidLabel") : t("paymentPendingLabel")}
          </p>
        </div>

        {role === "farmer" && !isPaid && order.status !== "cancelled" && (
          <div className="mt-4">
            <BigButton
              variant="secondary"
              icon={Banknote}
              disabled={busy}
              onClick={() => setConfirmAction("paid")}
            >
              {t("markPaidByFarmerButton")}
            </BigButton>
          </div>
        )}

        {confirmAction === "paid" && (
          <div className="mt-4 rounded-2xl border-2 border-green-400 bg-green-50 p-4">
            <p className="text-lg font-bold text-green-950">
              {t("confirmMarkPaidTitle")}
            </p>
            <p className="mt-1 text-base text-slate-800">
              {t("confirmMarkPaidBody")}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <BigButton disabled={busy} onClick={handleMarkPaid}>
                {busy ? t("pleaseWait") : t("confirmMarkPaidYes")}
              </BigButton>
              <BigButton
                variant="secondary"
                onClick={() => setConfirmAction(null)}
              >
                {t("cancelButton")}
              </BigButton>
            </div>
          </div>
        )}
      </section>

      {/* Order Status Controls */}
      <section className="space-y-4 rounded-3xl border-2 border-green-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <ClipboardList className="h-6 w-6 text-green-700" aria-hidden="true" />
          <h2 className="text-xl font-extrabold text-green-950">
            {t("orderStatusLabel")}
          </h2>
        </div>

        {role === "farmer" && nextStatuses.length > 0 && (
          <div className="space-y-3">
            <p className="text-base font-bold text-slate-800">
              {t("updateOrderStatusTitle")}
            </p>
            <div className="flex flex-wrap gap-3">
              {nextStatuses.map((step) => {
                const stepMeta = ORDER_STATUS_META[step];
                return (
                  <BigButton
                    key={step}
                    icon={ArrowRight}
                    disabled={busy}
                    onClick={() => handleMoveStatus(step)}
                  >
                    {t("nextStepPrefix")}: {t(stepMeta.labelKey)}
                  </BigButton>
                );
              })}
            </div>
          </div>
        )}

        {canCancel && (
          <div className="border-t border-green-100 pt-4">
            <BigButton
              variant="subtle"
              icon={XCircle}
              disabled={busy}
              onClick={() => setConfirmAction("cancel")}
              className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
            >
              {t("cancelOrderButton")}
            </BigButton>
          </div>
        )}

        {confirmAction === "cancel" && (
          <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4">
            <p className="text-lg font-bold text-red-950">
              {t("confirmCancelOrderTitle")}
            </p>
            <p className="mt-1 text-base text-red-900">
              {t("confirmCancelOrderBody")}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <BigButton
                disabled={busy}
                onClick={handleCancelOrder}
                className="border-red-800 bg-red-700 text-white hover:bg-red-800"
              >
                {busy ? t("pleaseWait") : t("confirmCancelYes")}
              </BigButton>
              <BigButton
                variant="secondary"
                onClick={() => setConfirmAction(null)}
              >
                {t("cancelButton")}
              </BigButton>
            </div>
          </div>
        )}
      </section>

      {/* Direct Chat inside Order Detail (for purchase-request orders) */}
      {order.purchaseRequestId && (
        <ChatPanel
          purchaseRequestId={order.purchaseRequestId}
          orderId={order.id}
        />
      )}
    </div>
  );
}
