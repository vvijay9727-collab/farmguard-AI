import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardList,
  MapPin,
  Sprout,
  XCircle,
} from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { getUnitLabel } from "../services/productService";
import {
  REQUIREMENT_STATUS_META,
  RESPONSE_STATUS_META,
  approveRequirementResponse,
  getBuyerRequirementResponses,
  rejectRequirementResponse,
} from "../services/requirementService";
import { BigButton } from "../components/BigButton";
import { SmartImage } from "../components/SmartImage";

export function BuyerRequirementDetailPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [requirement, setRequirement] = useState(null);
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { responseId, type: "approve" | "reject" }

  async function loadDetails() {
    setLoading(true);
    setError("");
    try {
      const data = await getBuyerRequirementResponses(id);
      setRequirement(data.requirement || null);
      setResponses(data.responses || []);
    } catch (err) {
      setError(err.message || t("wantedErrLoad"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetails();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleApprove(responseId) {
    setBusyId(responseId);
    setError("");
    setStatusMessage("");
    try {
      await approveRequirementResponse(responseId);
      setConfirmAction(null);
      setStatusMessage(t("wantedApprovedSuccessMsg"));
      await loadDetails();
    } catch (err) {
      setError(err.message || t("wantedErrApprove"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(responseId) {
    setBusyId(responseId);
    setError("");
    setStatusMessage("");
    try {
      await rejectRequirementResponse(responseId);
      setConfirmAction(null);
      setStatusMessage(t("wantedRejectedSuccessMsg"));
      await loadDetails();
    } catch (err) {
      setError(err.message || t("wantedErrReject"));
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-lg font-bold text-green-900">
        {t("loadingRequests")}
      </div>
    );
  }

  if (!requirement) {
    return (
      <div className="space-y-4">
        <BigButton
          variant="secondary"
          icon={ArrowLeft}
          onClick={() => navigate("/buyer/requirements")}
        >
          {t("wantedBackToList")}
        </BigButton>
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {error || t("wantedErrLoad")}
        </div>
      </div>
    );
  }

  const reqMeta =
    REQUIREMENT_STATUS_META[requirement.status] || REQUIREMENT_STATUS_META.open;
  const unitText = getUnitLabel(requirement.unit, t);

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/buyer/requirements")}
      >
        {t("wantedBackToList")}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <span
          className={`inline-flex rounded-full border px-3 py-1 text-xs font-extrabold ${reqMeta.badgeClass}`}
        >
          {t(reqMeta.labelKey)}
        </span>
        <h1 className="mt-2 text-2xl font-extrabold text-green-950 sm:text-3xl">
          {requirement.productName}
        </h1>
        <p className="mt-2 text-base font-bold text-slate-800">
          {t("wantedRemainingLabel")}:{" "}
          {requirement.remainingQuantity ?? requirement.quantity} /{" "}
          {requirement.quantity} {unitText} • {requirement.location}
        </p>
        {requirement.maxPricePerUnit ? (
          <p className="mt-1 text-sm font-semibold text-slate-700">
            {t("wantedMaxPriceLabel")}: ₹{requirement.maxPricePerUnit}/{unitText}
          </p>
        ) : null}
        {requirement.notes && (
          <p className="mt-2 text-sm font-medium text-slate-700">
            {requirement.notes}
          </p>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-bold text-red-900"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border-2 border-green-400 bg-green-50 px-4 py-3 text-base font-bold text-green-950"
        >
          <CheckCircle2 className="h-5 w-5 text-green-700" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-green-950">
          {t("wantedResponsesHeading")} ({responses.length})
        </h2>

        {responses.length === 0 ? (
          <div className="rounded-3xl border-2 border-green-200 bg-white p-8 text-center text-base font-bold text-slate-700">
            {t("wantedNoResponsesYet")}
          </div>
        ) : (
          <div className="grid gap-4">
            {responses.map((resp) => {
              const respMeta =
                RESPONSE_STATUS_META[resp.status] ||
                RESPONSE_STATUS_META.farmer_responded;
              const isPending = resp.status === "farmer_responded";
              const isBusy = busyId === resp.id;
              const isConfirming = confirmAction?.responseId === resp.id;

              return (
                <article
                  key={resp.id}
                  className="space-y-4 rounded-3xl border-2 border-green-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-4 sm:flex-row">
                    {resp.product?.firstImage && (
                      <div className="h-28 w-28 shrink-0 overflow-hidden rounded-2xl border border-green-200">
                        <SmartImage
                          imageUrl={resp.product.firstImage}
                          thumbnailUrl={resp.product.firstImage}
                          alt={resp.product.productName || requirement.productName}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}

                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex rounded-full border px-3 py-1 text-xs font-extrabold ${respMeta.badgeClass}`}
                          >
                            {t(respMeta.labelKey)}
                          </span>
                          {resp.source === "voice_call" && (
                            <span className="rounded-full border border-indigo-300 bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-950">
                              {t("sourcePhoneCallBadge")}
                            </span>
                          )}
                        </div>
                        <span className="text-lg font-extrabold text-green-950">
                          ₹{resp.pricePerUnit}/{unitText}
                        </span>
                      </div>

                      <h3 className="flex items-center gap-2 text-xl font-extrabold text-green-950">
                        <Sprout className="h-5 w-5 text-green-700" aria-hidden="true" />
                        <span>{resp.product?.productName || requirement.productName}</span>
                      </h3>

                      <p className="flex flex-wrap items-center gap-3 text-sm font-bold text-slate-700">
                        <span>
                          {t("farmerByLabel")}: {resp.farmer?.name}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-4 w-4 text-green-700" aria-hidden="true" />
                          {resp.farmer?.location}
                        </span>
                      </p>

                      <p className="text-base font-extrabold text-green-900">
                        {t("wantedOfferedQtyLabel")}: {resp.quantityOffered}{" "}
                        {unitText} • {t("estimatedTotalLabel")}: ₹{resp.totalAmount}
                      </p>

                      {resp.message && (
                        <p className="rounded-2xl bg-green-50 p-3 text-sm font-semibold text-slate-800">
                          “{resp.message}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 border-t border-green-100 pt-3">
                    {isPending && requirement.status === "open" && (
                      <>
                        <BigButton
                          icon={Check}
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmAction({ responseId: resp.id, type: "approve" })
                          }
                        >
                          {t("wantedApproveBtn")}
                        </BigButton>
                        <BigButton
                          variant="subtle"
                          icon={XCircle}
                          disabled={isBusy}
                          onClick={() =>
                            setConfirmAction({ responseId: resp.id, type: "reject" })
                          }
                          className="border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                        >
                          {t("wantedRejectBtn")}
                        </BigButton>
                      </>
                    )}

                    {resp.orderId && (
                      <BigButton
                        icon={ClipboardList}
                        onClick={() => navigate(`/buyer/orders/${resp.orderId}`)}
                      >
                        {t("wantedViewOrderBtn")}
                      </BigButton>
                    )}
                  </div>

                  {isConfirming && (
                    <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
                      <p className="text-base font-extrabold text-amber-950">
                        {confirmAction.type === "approve"
                          ? t("wantedConfirmApproveMsg")
                          : t("wantedConfirmRejectMsg")}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-3">
                        <BigButton
                          disabled={isBusy}
                          onClick={() =>
                            confirmAction.type === "approve"
                              ? handleApprove(resp.id)
                              : handleReject(resp.id)
                          }
                        >
                          {isBusy
                            ? t("pleaseWait")
                            : confirmAction.type === "approve"
                              ? t("wantedApproveBtn")
                              : t("wantedRejectBtn")}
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
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
