import { useNavigate } from "react-router-dom";
import { ArrowLeft, Sprout } from "lucide-react";
import { useTranslation } from "../hooks/useTranslation";
import { BigButton } from "../components/BigButton";
import { RoleDashboardHome } from "../components/RoleDashboardHome";

export function FarmerProfilePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <BigButton
        variant="secondary"
        icon={ArrowLeft}
        onClick={() => navigate("/farmer/dashboard")}
      >
        {t("backToDashboard")}
      </BigButton>

      <RoleDashboardHome
        role="farmer"
        icon={Sprout}
        dashboardTitleKey="cardMyProfileTitle"
        roleLabelKey="roleLabelFarmer"
        noteKey="farmerNextNote"
      />
    </div>
  );
}
