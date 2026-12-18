import { RequestsListView } from "../components/RequestsListView";

export function FarmerRequestsPage() {
  return (
    <RequestsListView
      role="farmer"
      titleKey="farmerRequestsPageTitle"
      subtitleKey="farmerRequestsPageSubtitle"
    />
  );
}
