import { ShoppingBag } from "lucide-react";
import { RoleAuthForm } from "../components/RoleAuthForm";

export function BuyerAuthPage() {
  return (
    <RoleAuthForm
      role="buyer"
      icon={ShoppingBag}
      titleKey="buyerAuthTitle"
      subtitleKey="buyerAuthSubtitle"
    />
  );
}
