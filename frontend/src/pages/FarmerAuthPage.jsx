import { Sprout } from "lucide-react";
import { RoleAuthForm } from "../components/RoleAuthForm";

export function FarmerAuthPage() {
  return (
    <RoleAuthForm
      role="farmer"
      icon={Sprout}
      titleKey="farmerAuthTitle"
      subtitleKey="farmerAuthSubtitle"
    />
  );
}
