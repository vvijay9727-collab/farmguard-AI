import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, LogIn, UserPlus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTranslation } from "../hooks/useTranslation";
import { BigButton } from "./BigButton";
import { LanguageSelector } from "./LanguageSelector";

const BUYER_TYPE_OPTIONS = [
  { value: "individual", labelKey: "buyerTypeIndividual" },
  { value: "retailer", labelKey: "buyerTypeRetailer" },
  { value: "wholesaler", labelKey: "buyerTypeWholesaler" },
  { value: "restaurant", labelKey: "buyerTypeRestaurant" },
  { value: "business", labelKey: "buyerTypeBusiness" },
];

/**
 * Shared accessible registration/login form parameterized for either "farmer" or "buyer".
 */
export function RoleAuthForm({ role, icon: RoleIcon, titleKey, subtitleKey }) {
  const { t, language } = useTranslation();
  const { login, register } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [location, setLocation] = useState("");
  const [buyerType, setBuyerType] = useState("individual");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";
  const isBuyer = role === "buyer";
  const dashboardPath = role === "farmer" ? "/farmer/dashboard" : "/buyer/dashboard";
  const otherAuthPath = role === "farmer" ? "/buyer/auth" : "/farmer/auth";
  const otherAuthPromptKey =
    role === "farmer" ? "switchRoleToBuyer" : "switchRoleToFarmer";

  function validateForm() {
    const cleanMobile = mobile.replace(/[\s()-]/g, "").trim();
    if (!/^\+?[0-9]{10,15}$/.test(cleanMobile)) {
      return t("errMobileInvalid");
    }
    if (password.length < 6) {
      return t("errPasswordMin");
    }
    if (isRegister) {
      if (name.trim().length < 2) {
        return t("errNameRequired");
      }
      if (location.trim().length < 2) {
        return t("errLocationRequired");
      }
    }
    return "";
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        await register({
          name: name.trim(),
          mobile: mobile.trim(),
          ...(isBuyer && email.trim() ? { email: email.trim() } : {}),
          location: location.trim(),
          password,
          role,
          preferredLanguage: language,
          ...(isBuyer ? { buyerType } : {}),
        });
      } else {
        await login({
          mobile: mobile.trim(),
          password,
          role,
        });
      }
      navigate(dashboardPath, { replace: true });
    } catch (err) {
      setError(err.message || t("errGenericAuth"));
    } finally {
      setSubmitting(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl border-2 border-green-300 bg-white px-4 py-3 text-base text-slate-900 placeholder:text-slate-500 focus:border-green-700 focus:outline-none";

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-2xl border-2 border-green-300 bg-white px-4 py-2 text-base font-bold text-green-950 hover:bg-green-50"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          <span>{t("backButton")}</span>
        </Link>
      </div>

      <section className="rounded-3xl border-2 border-green-300 bg-green-50 p-5 sm:p-8">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-green-700 text-white">
            <RoleIcon className="h-7 w-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-green-950 sm:text-3xl">
              {t(titleKey)}
            </h1>
            <p className="mt-1 text-sm text-slate-800 sm:text-base">
              {t(subtitleKey)}
            </p>
          </div>
        </div>

        {/* Login / Register Toggle */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={[
              "min-h-12 cursor-pointer rounded-2xl border-2 px-4 py-2.5 text-base font-bold transition",
              mode === "login"
                ? "border-green-800 bg-green-700 text-white"
                : "border-green-300 bg-white text-green-950 hover:bg-green-100",
            ].join(" ")}
          >
            {t("loginTab")}
          </button>

          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
            }}
            className={[
              "min-h-12 cursor-pointer rounded-2xl border-2 px-4 py-2.5 text-base font-bold transition",
              mode === "register"
                ? "border-green-800 bg-green-700 text-white"
                : "border-green-300 bg-white text-green-950 hover:bg-green-100",
            ].join(" ")}
          >
            {t("registerTab")}
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border-2 border-red-400 bg-red-50 px-4 py-3 text-base font-semibold text-red-900"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {isRegister && (
            <>
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("nameLabel")}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("namePlaceholder")}
                  className={inputClass}
                  autoComplete="name"
                />
              </div>

              <div className="rounded-2xl border border-green-200 bg-white p-3.5">
                <span className="mb-2 block text-base font-bold text-green-950">
                  {t("preferredLanguageLabel")}
                </span>
                <LanguageSelector variant="compact" />
              </div>
            </>
          )}

          <div>
            <label className="block text-base font-bold text-green-950">
              {t("mobileLabel")}
            </label>
            <input
              type="tel"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              placeholder={t("mobilePlaceholder")}
              className={inputClass}
              autoComplete="tel"
            />
          </div>

          {isRegister && isBuyer && (
            <>
              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("emailOptionalLabel")}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("emailPlaceholder")}
                  className={inputClass}
                  autoComplete="email"
                />
              </div>

              <div>
                <label className="block text-base font-bold text-green-950">
                  {t("buyerTypeLabel")}
                </label>
                <select
                  value={buyerType}
                  onChange={(e) => setBuyerType(e.target.value)}
                  className={inputClass}
                >
                  {BUYER_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {t(opt.labelKey)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {isRegister && (
            <div>
              <label className="block text-base font-bold text-green-950">
                {t("locationLabel")}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={t("locationPlaceholder")}
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label className="block text-base font-bold text-green-950">
              {t("passwordLabel")}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("passwordPlaceholder")}
              className={inputClass}
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </div>

          <div className="pt-2">
            <BigButton
              type="submit"
              icon={isRegister ? UserPlus : LogIn}
              disabled={submitting}
              fullWidth
            >
              {submitting
                ? t("pleaseWait")
                : isRegister
                  ? t("submitRegisterButton")
                  : t("submitLoginButton")}
            </BigButton>
          </div>
        </form>

        <div className="mt-5 space-y-3 border-t border-green-200 pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setMode(isRegister ? "login" : "register");
              setError("");
            }}
            className="cursor-pointer text-base font-bold text-green-800 underline hover:text-green-950"
          >
            {isRegister
              ? t("switchToLoginPrompt")
              : t("switchToRegisterPrompt")}
          </button>

          <div>
            <Link
              to={otherAuthPath}
              className="text-sm font-semibold text-slate-700 underline hover:text-green-900"
            >
              {t(otherAuthPromptKey)}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
