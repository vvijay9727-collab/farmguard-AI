import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../hooks/useTranslation";

const ROLE_HOME = {
  farmer: "/farmer/dashboard",
  buyer: "/buyer/dashboard",
};

const ROLE_AUTH = {
  farmer: "/farmer/auth",
  buyer: "/buyer/auth",
};

/**
 * Restricts a route strictly to either "farmer" or "buyer".
 * If an authenticated user visits the other role's URL, redirects to their own dashboard.
 */
export function ProtectedRoute({ allowedRole, children }) {
  const { user, isAuthenticated, loading } = useAuth();
  const { t } = useTranslation();

  if (loading) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border-2 border-green-200 bg-green-50 p-6 text-center text-lg font-bold text-green-950">
        {t("checkingSession")}
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={ROLE_AUTH[allowedRole] || "/"} replace />;
  }

  if (user.role !== allowedRole) {
    return <Navigate to={ROLE_HOME[user.role] || "/"} replace />;
  }

  return children;
}
