import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, ClipboardList, Eye, ImageOff, User } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { getUnitLabel } from "../services/productService";
import { ORDER_STATUS_META, listMyOrders } from "../services/transactionService";
import { apiUrl } from "../services/api";
import { BigButton } from "./BigButton";

export function OrdersListView({ role }) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const dashboardPath =
    role === "farmer" ? "/farmer/dashboard" : "/buyer/dashboard";
  const backLabel =
    role === "farmer" ? t("backToDashboard") : t("backToBuyerDashboard");
  const detailBase = role === "farmer" ? "/farmer/orders" : "/buyer/orders";
  const subtitle =
    role === "farmer" ? t("farmerOrdersSubtitle") : t("buyerOrdersSubtitle");

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await listMyOrders();
        if (active) setOrders(data.orders || []);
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
  }, [t]);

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
            <ClipboardList className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t("ordersPageTitle")}
            </h1>
            <p className="mt-1 text-base text-slate-800">{subtitle}</p>
          </div>
        </div>
      </section>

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
          {t("loadingOrders")}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border-2 border-green-200 bg-green-50 p-8 text-center">
          <p className="text-xl font-extrabold text-green-950">
            {t("emptyOrdersTitle")}
          </p>
          <p className="mt-2 text-base text-slate-800">{t("emptyOrdersHint")}</p>
        </div>
      ) : (
        <div className="grid gap-5">
          {orders.map((order) => {
            const meta =
              ORDER_STATUS_META[order.status] || ORDER_STATUS_META.accepted;
            const unitLabel = getUnitLabel(order.unit, t);
            const otherName =
              role === "farmer" ? order.buyer?.name : order.farmer?.name;
            const otherLabel =
              role === "farmer" ? t("buyerLabel") : t("farmerByLabel");

            return (
              <article
                key={order.id}
                className="rounded-3xl border-2 border-green-300 bg-white p-5 shadow-xs sm:p-6"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-green-200 bg-green-50">
                      {order.product?.firstImage ? (
                        <img
                          src={apiUrl(order.product.firstImage)}
                          alt={order.productName}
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
                          {order.productName}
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
                          {otherLabel}: {otherName}
                        </span>
                      </p>

                      <p className="text-base font-extrabold text-green-950">
                        {order.quantity} {unitLabel} • {t("totalAmountLabel")}:{" "}
                        {t("rupeePerUnitPrefix")}
                        {order.totalAmount}
                      </p>
                      {order.collectionDetails?.method && (
                        <p className="text-xs font-bold text-green-800">
                          {t("collectionMethodLabel")}:{" "}
                          {t(
                            order.collectionDetails.method === "buyer_pickup"
                              ? "methodBuyerPickup"
                              : order.collectionDetails.method === "farmer_delivery"
                                ? "methodFarmerDelivery"
                                : "methodOther"
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <BigButton
                    icon={Eye}
                    onClick={() => navigate(`${detailBase}/${order.id}`)}
                  >
                    {t("viewDetailsButton")}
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
