import { RequestsListView } from "../components/RequestsListView";

export function BuyerNegotiationsPage() {
  return (
    <RequestsListView
      role="buyer"
      negotiatingOnly
      titleKey="buyerNegotiationsPageTitle"
      subtitleKey="buyerNegotiationsPageSubtitle"
    />
  );
}
