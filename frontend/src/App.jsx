import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { LanguageProvider } from "./context/LanguageContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ConnectionProvider } from "./context/ConnectionContext";
import { LowDataProvider } from "./context/LowDataContext";
import { MainLayout } from "./layouts/MainLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LandingPage } from "./pages/LandingPage";
import { useTranslation } from "./hooks/useTranslation";

function lazyNamed(importer, exportName) {
  return lazy(() =>
    importer().then((mod) => ({ default: mod[exportName] }))
  );
}

const FarmerAuthPage = lazyNamed(() => import("./pages/FarmerAuthPage"), "FarmerAuthPage");
const BuyerAuthPage = lazyNamed(() => import("./pages/BuyerAuthPage"), "BuyerAuthPage");
const FarmerDashboardPage = lazyNamed(() => import("./pages/FarmerDashboardPage"), "FarmerDashboardPage");
const FarmerProfilePage = lazyNamed(() => import("./pages/FarmerProfilePage"), "FarmerProfilePage");
const FarmerComingSoonPage = lazyNamed(() => import("./pages/FarmerComingSoonPage"), "FarmerComingSoonPage");
const MyFarmPage = lazyNamed(() => import("./pages/MyFarmPage"), "MyFarmPage");
const MyCropsPage = lazyNamed(() => import("./pages/MyCropsPage"), "MyCropsPage");
const CropFormPage = lazyNamed(() => import("./pages/CropFormPage"), "CropFormPage");
const MyProductsPage = lazyNamed(() => import("./pages/MyProductsPage"), "MyProductsPage");
const ProductFormPage = lazyNamed(() => import("./pages/ProductFormPage"), "ProductFormPage");
const FarmerRequestsPage = lazyNamed(() => import("./pages/FarmerRequestsPage"), "FarmerRequestsPage");
const FarmerRequestDetailPage = lazyNamed(() => import("./pages/FarmerRequestDetailPage"), "FarmerRequestDetailPage");
const FarmerOrdersPage = lazyNamed(() => import("./pages/FarmerOrdersPage"), "FarmerOrdersPage");
const FarmerOrderDetailPage = lazyNamed(() => import("./pages/FarmerOrderDetailPage"), "FarmerOrderDetailPage");
const FarmerMessagesPage = lazyNamed(() => import("./pages/FarmerMessagesPage"), "FarmerMessagesPage");
const FarmerNotificationsPage = lazyNamed(() => import("./pages/FarmerNotificationsPage"), "FarmerNotificationsPage");
const BuyerDashboardPage = lazyNamed(() => import("./pages/BuyerDashboardPage"), "BuyerDashboardPage");
const BuyerProfilePage = lazyNamed(() => import("./pages/BuyerProfilePage"), "BuyerProfilePage");
const BuyerComingSoonPage = lazyNamed(() => import("./pages/BuyerComingSoonPage"), "BuyerComingSoonPage");
const MarketplacePage = lazyNamed(() => import("./pages/MarketplacePage"), "MarketplacePage");
const ProductDetailsPage = lazyNamed(() => import("./pages/ProductDetailsPage"), "ProductDetailsPage");
const CompareProductsPage = lazyNamed(() => import("./pages/CompareProductsPage"), "CompareProductsPage");
const BuyerRequestsPage = lazyNamed(() => import("./pages/BuyerRequestsPage"), "BuyerRequestsPage");
const BuyerNegotiationsPage = lazyNamed(() => import("./pages/BuyerNegotiationsPage"), "BuyerNegotiationsPage");
const BuyerRequestDetailPage = lazyNamed(() => import("./pages/BuyerRequestDetailPage"), "BuyerRequestDetailPage");
const BuyerOrdersPage = lazyNamed(() => import("./pages/BuyerOrdersPage"), "BuyerOrdersPage");
const BuyerOrderDetailPage = lazyNamed(() => import("./pages/BuyerOrderDetailPage"), "BuyerOrderDetailPage");
const BuyerMessagesPage = lazyNamed(() => import("./pages/BuyerMessagesPage"), "BuyerMessagesPage");
const BuyerNotificationsPage = lazyNamed(() => import("./pages/BuyerNotificationsPage"), "BuyerNotificationsPage");
const AiAssistantPage = lazyNamed(() => import("./pages/AiAssistantPage"), "AiAssistantPage");
const FarmerWeatherPage = lazyNamed(() => import("./pages/FarmerWeatherPage"), "FarmerWeatherPage");
const FarmerSyncPage = lazyNamed(() => import("./pages/FarmerSyncPage"), "FarmerSyncPage");
const FarmerWantedPage = lazyNamed(() => import("./pages/FarmerWantedPage"), "FarmerWantedPage");
const CropDiseasePage = lazyNamed(() => import("./pages/CropDiseasePage"), "CropDiseasePage");
const BuyerRequirementsPage = lazyNamed(() => import("./pages/BuyerRequirementsPage"), "BuyerRequirementsPage");
const BuyerRequirementDetailPage = lazyNamed(() => import("./pages/BuyerRequirementDetailPage"), "BuyerRequirementDetailPage");

function RouteLoadingFallback() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      className="flex min-h-48 items-center justify-center rounded-3xl border-2 border-green-200 bg-white p-6 text-lg font-extrabold text-green-900"
    >
      {t("loadingText")}
    </div>
  );
}

const ROLE_DASHBOARD = {
  farmer: "/farmer/dashboard",
  buyer: "/buyer/dashboard",
};

function GuestOnlyRoute({ children }) {
  const { user, isAuthenticated, loading } = useAuth();
  if (!loading && isAuthenticated && user) {
    return <Navigate to={ROLE_DASHBOARD[user.role] || "/"} replace />;
  }
  return children;
}

function HomeRoute() {
  const navigate = useNavigate();
  return (
    <GuestOnlyRoute>
      <LandingPage onSelectRole={(role) => navigate(`/${role}/auth`)} />
    </GuestOnlyRoute>
  );
}

function CatchAllRoute() {
  const { user, isAuthenticated, loading } = useAuth();
  if (!loading && isAuthenticated && user) {
    return <Navigate to={ROLE_DASHBOARD[user.role] || "/"} replace />;
  }
  return <Navigate to="/" replace />;
}

function AppShell() {
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const showHomeButton = !isAuthenticated && location.pathname !== "/";

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <MainLayout
      showHomeButton={showHomeButton}
      onHomeClick={() => navigate("/")}
      showLogoutButton={isAuthenticated}
      onLogoutClick={handleLogout}
    >
      <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route
          path="/farmer/auth"
          element={
            <GuestOnlyRoute>
              <FarmerAuthPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/buyer/auth"
          element={
            <GuestOnlyRoute>
              <BuyerAuthPage />
            </GuestOnlyRoute>
          }
        />
        <Route
          path="/farmer/dashboard"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/farm"
          element={
            <ProtectedRoute allowedRole="farmer">
              <MyFarmPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/crops"
          element={
            <ProtectedRoute allowedRole="farmer">
              <MyCropsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/crops/new"
          element={
            <ProtectedRoute allowedRole="farmer">
              <CropFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/crops/:id/edit"
          element={
            <ProtectedRoute allowedRole="farmer">
              <CropFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/products"
          element={
            <ProtectedRoute allowedRole="farmer">
              <MyProductsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/products/new"
          element={
            <ProtectedRoute allowedRole="farmer">
              <ProductFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/products/:id/edit"
          element={
            <ProtectedRoute allowedRole="farmer">
              <ProductFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/requests"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/requests/:id"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerRequestDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/orders"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/orders/:id"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerOrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/messages"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerMessagesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/notifications"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerNotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/ai"
          element={
            <ProtectedRoute allowedRole="farmer">
              <AiAssistantPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/weather"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerWeatherPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/sync"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerSyncPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/wanted"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerWantedPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/disease-detection"
          element={
            <ProtectedRoute allowedRole="farmer">
              <CropDiseasePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/disease-detection/history"
          element={
            <ProtectedRoute allowedRole="farmer">
              <CropDiseasePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/profile"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/farmer/coming-soon/:feature"
          element={
            <ProtectedRoute allowedRole="farmer">
              <FarmerComingSoonPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/dashboard"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/marketplace"
          element={
            <ProtectedRoute allowedRole="buyer">
              <MarketplacePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/marketplace/:id"
          element={
            <ProtectedRoute allowedRole="buyer">
              <ProductDetailsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/compare"
          element={
            <ProtectedRoute allowedRole="buyer">
              <CompareProductsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/requests"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/negotiations"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerNegotiationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/requests/:id"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerRequestDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/requirements"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerRequirementsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/requirements/:id"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerRequirementDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/orders"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerOrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/orders/:id"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerOrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/messages"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerMessagesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/notifications"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerNotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/ai"
          element={
            <ProtectedRoute allowedRole="buyer">
              <AiAssistantPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/profile"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/buyer/coming-soon/:feature"
          element={
            <ProtectedRoute allowedRole="buyer">
              <BuyerComingSoonPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<CatchAllRoute />} />
      </Routes>
      </Suspense>
    </MainLayout>
  );
}

function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <AuthProvider>
          <LowDataProvider>
            <ConnectionProvider>
              <AppShell />
            </ConnectionProvider>
          </LowDataProvider>
        </AuthProvider>
      </LanguageProvider>
    </BrowserRouter>
  );
}

export default App;
