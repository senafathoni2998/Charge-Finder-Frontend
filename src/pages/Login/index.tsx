import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { AuthPage } from "../../components";
import { noticeSeen } from "../../features/auth/authSlice";
import type { LoginValues } from "../../forms/schemas";
import { getRememberedLoginEmail } from "./loginStorage";
import { loginRequest } from "./loginRoute";
import LoginFormCard from "./components/LoginFormCard";

// Login page container. The form state lives in LoginFormCard (react-hook-form);
// this page owns the submit side-effects (API call). Once somebody is signed in,
// RedirectIfAuth takes them on.
export default function ChargeFinderLoginPage() {
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const { t } = useTranslation("login");

  // Google can have sent them back here without signing in.
  const [searchParams, setSearchParams] = useSearchParams();
  const reason = searchParams.get("google");
  const [serverError, setServerError] = useState<string | null>(() =>
    reason && reason !== "cancelled"
      ? t([`google.refused.${reason}`, "google.failed"])
      : null,
  );
  // Said once. A reload would say it again.
  useEffect(() => {
    if (!reason) return;
    setSearchParams(
      (params) => {
        params.delete("google");
        return params;
      },
      { replace: true, state },
    );
  }, [reason, setSearchParams, state]);

  // Stays on this page, and is not said again on the next.
  const [notice] = useState(useAppSelector((state) => state.auth.notice));
  const dispatch = useAppDispatch();
  useEffect(() => {
    dispatch(noticeSeen());
  }, [dispatch]);
  // Empty, not a demo address. Prefilling credentials that belong to nobody
  // guaranteed a failed first sign-in for every returning user.
  const [defaultEmail] = useState(
    () => state?.email || getRememberedLoginEmail() || "",
  );

  // Validated by zodResolver(loginSchema) before this runs.
  const handleLogin = async (values: LoginValues, remember: boolean) => {
    setServerError(null);
    const result = await loginRequest({
      email: values.email,
      password: values.password,
      remember,
    });
    if (!result.ok) setServerError(result.error);
  };

  // Takes the place of this page, so that Back leads to where somebody came from.
  const handleNavigateToSignup = () => {
    navigate(`/signup${search}`, { replace: true, state });
  };

  // Comes back here, with the email in the same way.
  const handleForgotPassword = (email: string) => {
    navigate(`/forgot-password${search}`, {
      replace: true,
      state: { ...state, email },
    });
  };

  return (
    <AuthPage title={t("actions.signIn")}>
      <LoginFormCard
        defaultEmail={defaultEmail}
        notice={notice}
        serverError={serverError}
        onDismissError={() => setServerError(null)}
        onSubmit={handleLogin}
        onNavigateToSignup={handleNavigateToSignup}
        onForgotPassword={handleForgotPassword}
      />
    </AuthPage>
  );
}
