import { RequestsListView } from "../components/RequestsListView";

export function BuyerRequestsPage() {
  return (
    <RequestsListView
      role="buyer"
      titleKey="buyerRequestsPageTitle"
      subtitleKey="buyerRequestsPageSubtitle"
    />
  );
}
