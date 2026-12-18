import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, Handshake, ImageOff, Inbox, User } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { getUnitLabel } from "../services/productService";
import {
  REQUEST_STATUS_META,
  listMyPurchaseRequests,
} from "../services/transactionService";
import { apiUrl } from "../services/api";
import { BigButton } from "../components/BigButton";

const FILTER_OPTIONS = [
  { value: "", labelKey: "reqStatusAll" },
  { value: "pending", labelKey: "reqStatusPending" },
  { value: "offer_received", labelKey: "reqStatusOfferReceived" },
  { value: "negotiation", labelKey: "reqStatusNegotiation" },
  { value: "accepted", labelKey: "reqStatusAccepted" },
  { value: "rejected", labelKey: "reqStatusRejected" },
  { value: "cancelled", labelKey: "reqStatusCancelled" },
];

export function RequestsListView({
  role,
  negotiatingOnly = false,
  titleKey,
  subtitleKey,
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const dashboardPath =
    role === "farmer" ? "/farmer/dashboard" : "/buyer/dashboard";
  const backLabel =
    role === "farmer" ? t("backToDashboard") : t("backToBuyerDashboard");
  const detailBase =
    role === "farmer" ? "/farmer/requests" : "/buyer/requests";

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await listMyPurchaseRequests({
          status: negotiatingOnly ? "" : statusFilter,
          negotiating: negotiatingOnly,
        });
        if (active) setRequests(data.requests || []);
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
  }, [statusFilter, negotiatingOnly, t]);

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate(dashboardPath)}
      >
        {backLabel}
      </BigButton>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            {negotiatingOnly ? (
              <Handshake className="h-7 w-7" aria-hidden="true" />
            ) : (
              <Inbox className="h-7 w-7" aria-hidden="true" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t(titleKey)}
            </h1>
            <p className="mt-1 text-base text-slate-800">{t(subtitleKey)}</p>
          </div>
        </div>
      </section>

      {!negotiatingOnly && (
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value || "all"}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={[
                  "min-h-11 cursor-pointer rounded-2xl border-2 px-4 py-2 text-sm font-bold transition",
                  active
                    ? "border-green-800 bg-green-700 text-white"
                    : "border-green-300 bg-white text-green-950 hover:bg-green-50",
                ].join(" ")}
              >
                {t(opt.labelKey)}
              </button>
            );
          })}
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

      {loading ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center text-lg font-bold text-green-950">
          {t("loadingRequests")}
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <p className="text-xl font-extrabold text-green-950">
            {t("emptyRequestsTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">
            {negotiatingOnly ? t("emptyNegotiationsHint") : t("emptyRequestsHint")}
          </p>
        </div>
      ) : (
        <div className="grid gap-5">
          {requests.map((reqItem) => {
            const meta =
              REQUEST_STATUS_META[reqItem.status] || REQUEST_STATUS_META.pending;
            const latest = reqItem.latestOffer || {
              pricePerUnit: reqItem.listedPrice,
              quantity: reqItem.requestedQuantity,
            };
            const unitLabel = getUnitLabel(reqItem.unit, t);
            const otherPartyName =
              role === "farmer" ? reqItem.buyer?.name : reqItem.farmer?.name;
            const otherPartyLabel =
              role === "farmer" ? t("buyerLabel") : t("farmerByLabel");

            return (
              <article
                key={reqItem.id}
                className="rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-green-200 bg-green-50">
                      {reqItem.product?.firstImage ? (
                        <img
                          src={apiUrl(reqItem.product.firstImage)}
                          alt={reqItem.product.productName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-green-800">
                          <ImageOff className="h-7 w-7" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl font-extrabold text-green-950 sm:text-2xl">
                          {reqItem.product?.productName}
                        </h2>
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                        >
                          {t(meta.labelKey)}
                        </span>
                      </div>

                      <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                        <User className="h-4 w-4 text-green-700" aria-hidden="true" />
                        <span>
                          {otherPartyLabel}: {otherPartyName}
                        </span>
                      </p>

                      <p className="text-base font-extrabold text-green-950">
                        {t("latestOfferLabel")}: {t("rupeePerUnitPrefix")}
                        {latest.pricePerUnit} {t("perUnitWord")} {unitLabel} •{" "}
                        {latest.quantity} {unitLabel}
                      </p>
                    </div>
                  </div>

                  <BigButton
                    icon={Eye}
                    onClick={() => navigate(`${detailBase}/${reqItem.id}`)}
                  >
                    {t("viewRequestDetailsButton")}
                  </BigButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
