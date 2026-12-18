import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  Handshake,
  MessageSquare,
  X,
  XCircle,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { formatLocalizedDate } from "../services/farmService";
import { getUnitLabel } from "../services/productService";
import {
  OPEN_REQUEST_STATUSES,
  REQUEST_STATUS_META,
  acceptPurchaseRequest,
  cancelPurchaseRequest,
  counterOfferPurchaseRequest,
  getPurchaseRequestById,
  rejectPurchaseRequest,
} from "../services/transactionService";
import { BigButton } from "./BigButton";
import { ChatPanel } from "./ChatPanel";

export function RequestDetailView({ role }) {
  const { id } = useParams();
  const { t, language } = useTranslation();
  const navigate = useNavigate();

  const [requestDoc, setRequestDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Counter-offer form
  const [showCounter, setShowCounter] = useState(false);
  const [counterPrice, setCounterPrice] = useState("");
  const [counterQuantity, setCounterQuantity] = useState("");
  const [counterMessage, setCounterMessage] = useState("");

  // Confirmation panels
  const [confirmAction, setConfirmAction] = useState(null); // "accept" | "reject" | "cancel" | null
  const [rejectReason, setRejectReason] = useState("");

  const listPath = role === "farmer" ? "/farmer/requests" : "/buyer/requests";
  const orderBase = role === "farmer" ? "/farmer/orders" : "/buyer/orders";

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const doc = await getPurchaseRequestById(id);
        if (active && doc) {
          setRequestDoc(doc);
          const latest = doc.latestOffer;
          if (latest) {
            setCounterPrice(String(latest.pricePerUnit));
            setCounterQuantity(String(latest.quantity));
          }
        }
      } catch (err) {
        if (active) setError(err.message || t("errLoadRequests"));
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [id, t]);

  function syncAfterUpdate(updated) {
    setRequestDoc(updated);
    if (updated?.latestOffer) {
      setCounterPrice(String(updated.latestOffer.pricePerUnit));
      setCounterQuantity(String(updated.latestOffer.quantity));
    }
    setCounterMessage("");
    setShowCounter(false);
    setConfirmAction(null);
  }

  async function handleAccept() {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const result = await acceptPurchaseRequest(requestDoc.id);
      syncAfterUpdate(result.request);
      setStatusMessage(t("requestAcceptedMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errOrderAction")
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await rejectPurchaseRequest(
        requestDoc.id,
        rejectReason.trim()
      );
      syncAfterUpdate(updated);
      setStatusMessage(t("requestRejectedMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errLoadRequests")
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const updated = await cancelPurchaseRequest(requestDoc.id);
      syncAfterUpdate(updated);
      setStatusMessage(t("requestCancelledMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errLoadRequests")
      );
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleCounterSubmit(event) {
    event.preventDefault();
    setError("");
    setStatusMessage("");

    const numPrice = Number(counterPrice);
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setError(t("errProductPrice"));
      return;
    }
    const numQty = Number(counterQuantity);
    if (!Number.isFinite(numQty) || numQty <= 0) {
      setError(t("errProductQuantity"));
      return;
    }

    setBusy(true);
    try {
      const updated = await counterOfferPurchaseRequest(requestDoc.id, {
        pricePerUnit: numPrice,
        quantity: numQty,
        message: counterMessage.trim(),
      });
      syncAfterUpdate(updated);
      setStatusMessage(t("counterOfferSentMsg"));
    } catch (err) {
      setError(
        err?.needsInternet ? t("offlineNeedsInternet") : err.message || t("errSendRequest")
      );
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
          {t("loadingRequests")}
        </div>
      </div>
    );
  }

  if (!requestDoc) {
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
          {error || t("errLoadRequests")}
        </div>
      </div>
    );
  }

  const meta =
    REQUEST_STATUS_META[requestDoc.status] || REQUEST_STATUS_META.pending;
  const isOpen = OPEN_REQUEST_STATUSES.includes(requestDoc.status);
  const latestOffer = requestDoc.latestOffer;
  const canAcceptLatest = isOpen && latestOffer && latestOffer.by !== role;
  const waitingForOther = isOpen && latestOffer && latestOffer.by === role;
  const unitLabel = getUnitLabel(requestDoc.unit, t);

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
              {t("requestDetailTitle")}
            </span>
            <h1 className="mt-1 text-2xl font-extrabold text-green-950 sm:text-3xl">
              {requestDoc.product?.productName}
            </h1>
          </div>
          <span
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${meta.badgeClass}`}
          >
            {t(meta.labelKey)}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-green-200 bg-white p-4">
            <span className="block text-xs font-bold text-slate-600">
              {t("listedPriceLabel")}
            </span>
            <span className="mt-1 block text-xl font-extrabold text-green-950">
              {t("rupeePerUnitPrefix")}
              {requestDoc.listedPrice} {t("perUnitWord")} {unitLabel}
            </span>
          </div>

          {latestOffer && (
            <div className="rounded-2xl border border-green-300 bg-white p-4">
              <span className="block text-xs font-bold text-slate-600">
                {t("latestOfferLabel")}
              </span>
              <span className="mt-1 block text-xl font-extrabold text-green-950">
                {t("rupeePerUnitPrefix")}
                {latestOffer.pricePerUnit} {t("perUnitWord")} {unitLabel} •{" "}
                {latestOffer.quantity} {unitLabel}
              </span>
            </div>
          )}
        </div>

        <p className="mt-4 text-sm font-semibold text-green-900">
          {t("directPaymentArrangementNotice")}
        </p>

        {requestDoc.rejectionReason && (
          <p className="mt-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-bold text-red-900">
            {t("rejectionReasonLabel")}: {requestDoc.rejectionReason}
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

      {requestDoc.status === "accepted" && requestDoc.orderId && (
        <BigButton
          icon={ClipboardList}
          onClick={() => navigate(`${orderBase}/${requestDoc.orderId}`)}
          fullWidth
        >
          {t("viewLinkedOrderButton")}
        </BigButton>
      )}

      {/* Actions for open requests */}
      {isOpen && (
        <section className="space-y-4 rounded-3xl border-2 border-green-300 bg-white p-6">
          {waitingForOther && (
            <p className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-base font-semibold text-green-950">
              {t("waitingForOtherPartyMsg")}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {canAcceptLatest && (
              <BigButton
                icon={Check}
                disabled={busy}
                onClick={() => setConfirmAction("accept")}
              >
                {t("acceptOfferButton")}
              </BigButton>
            )}

            <BigButton
              variant="secondary"
              icon={Handshake}
              disabled={busy}
              onClick={() => {
                setShowCounter((v) => !v);
                setConfirmAction(null);
              }}
            >
              {t("counterOfferButton")}
            </BigButton>

            {role === "farmer" && (
              <BigButton
                variant="subtle"
                icon={XCircle}
                disabled={busy}
                onClick={() => setConfirmAction("reject")}
                className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
              >
                {t("rejectRequestButton")}
              </BigButton>
            )}

            {role === "buyer" && (
              <BigButton
                variant="subtle"
                icon={X}
                disabled={busy}
                onClick={() => setConfirmAction("cancel")}
                className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
              >
                {t("cancelRequestButton")}
              </BigButton>
            )}
          </div>

          {confirmAction === "accept" && (
            <div className="rounded-2xl border-2 border-green-500 bg-green-50 p-4">
              <p className="text-lg font-bold text-green-950">
                {t("confirmAcceptTitle")}
              </p>
              <p className="mt-1 text-base text-slate-800">
                {t("confirmAcceptBody")}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <BigButton disabled={busy} onClick={handleAccept}>
                  {busy ? t("pleaseWait") : t("confirmAcceptYes")}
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

          {confirmAction === "reject" && (
            <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4">
              <p className="text-lg font-bold text-red-950">
                {t("confirmRejectTitle")}
              </p>
              <p className="mt-1 text-base text-red-900">
                {t("confirmRejectBody")}
              </p>
              <div className="mt-3">
                <label className="block text-sm font-bold text-red-950">
                  {t("rejectionReasonLabel")}
                </label>
                <input
                  type="text"
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder={t("rejectionReasonPlaceholder")}
                  className={inputClass}
                />
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <BigButton
                  disabled={busy}
                  onClick={handleReject}
                  className="border-red-800 bg-red-700 text-white hover:bg-red-800"
                >
                  {busy ? t("pleaseWait") : t("confirmRejectYes")}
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

          {confirmAction === "cancel" && (
            <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-4">
              <p className="text-lg font-bold text-red-950">
                {t("confirmCancelRequestTitle")}
              </p>
              <p className="mt-1 text-base text-red-900">
                {t("confirmCancelRequestBody")}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <BigButton
                  disabled={busy}
                  onClick={handleCancel}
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

          {showCounter && (
            <form
              onSubmit={handleCounterSubmit}
              className="space-y-4 rounded-2xl border-2 border-green-300 bg-green-50 p-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("counterPriceLabel")}
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={counterPrice}
                    onChange={(e) => setCounterPrice(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-base font-bold text-green-950">
                    {t("counterQuantityLabel")} ({unitLabel})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={counterQuantity}
                    onChange={(e) => setCounterQuantity(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("counterMessageLabel")}
                </label>
                <input
                  type="text"
                  value={counterMessage}
                  onChange={(e) => setCounterMessage(e.target.value)}
                  placeholder={t("counterMessagePlaceholder")}
                  className={inputClass}
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <BigButton type="submit" disabled={busy}>
                  {busy ? t("pleaseWait") : t("counterOfferButton")}
                </BigButton>
                <BigButton
                  variant="secondary"
                  onClick={() => setShowCounter(false)}
                >
                  {t("cancelButton")}
                </BigButton>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Offer History Timeline */}
      <section className="rounded-3xl border-2 border-green-200 bg-white p-6">
        <h2 className="text-xl font-extrabold text-green-950">
          {t("offerHistoryTitle")}
        </h2>

        <div className="mt-4 space-y-3">
          {(requestDoc.offers || []).map((offer, index) => {
            const isFarmerOffer = offer.by === "farmer";
            return (
              <div
                key={offer.id || index}
                className={[
                  "rounded-2xl border-2 p-4",
                  isFarmerOffer
                    ? "border-green-300 bg-green-50"
                    : "border-blue-200 bg-blue-50/60",
                ].join(" ")}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-green-950">
                    {isFarmerOffer ? t("offerByFarmer") : t("offerByBuyer")}
                  </span>
                  <span className="text-xs font-semibold text-slate-600">
                    {formatLocalizedDate(offer.createdAt, language)}
                  </span>
                </div>

                <p className="mt-1.5 text-lg font-extrabold text-slate-900">
                  {t("rupeePerUnitPrefix")}
                  {offer.pricePerUnit} {t("perUnitWord")} {unitLabel} •{" "}
                  {offer.quantity} {unitLabel}
                </p>

                {offer.message && (
                  <p className="mt-1.5 flex items-start gap-2 text-base text-slate-800">
                    <MessageSquare
                      className="mt-0.5 h-4 w-4 shrink-0 text-green-700"
                      aria-hidden="true"
                    />
                    <span>{offer.message}</span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <ChatPanel
        purchaseRequestId={requestDoc.id}
        orderId={requestDoc.orderId}
      />
    </div>
  );
}
