import { useNavigate } from "react-router-dom";
import { ArrowLeft, ShoppingBag } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { BigButton } from "../components/BigButton";
import { RoleDashboardHome } from "../components/RoleDashboardHome";

export function BuyerProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/buyer/dashboard")}
      >
        {t("backToBuyerDashboard")}
      </BigButton>

      <RoleDashboardHome
        role="buyer"
        icon={ShoppingBag}
        dashboardTitleKey="cardBuyerProfileTitle"
        roleLabelKey="roleLabelBuyer"
        noteKey="buyerNextNote"
      />
    </div>
  );
}
