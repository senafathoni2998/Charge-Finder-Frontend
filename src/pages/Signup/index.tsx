import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { AuthPage } from "../../components";
import type { SignupFormValues } from "../../forms/schemas";
import { signupRequest } from "./signupRoute";
import SignupFormCard from "./components/SignupFormCard";

// Signup page container. The form state lives in SignupFormCard (react-hook-form);
// this page owns the submit side-effects (API call). Once somebody has an account they
// are signed in, and RedirectIfAuth takes them on.
export default function ChargeFinderSignupPage() {
  const navigate = useNavigate();
  const { search, state } = useLocation();
  const { t } = useTranslation("signup");

  const [serverError, setServerError] = useState<string | null>(null);

  // Validated by zodResolver(signupFormSchema) before this runs.
  const handleSignup = async (
    values: SignupFormValues,
    opts: { remember: boolean; image: File | null }
  ) => {
    setServerError(null);
    const result = await signupRequest({
      name: values.name,
      region: values.region,
      email: values.email,
      password: values.password,
      remember: opts.remember,
      image: opts.image,
    });
    if (!result.ok) setServerError(result.error);
  };

  // Takes the place of this page, so that Back leads to where somebody came from.
  const handleNavigateToLogin = () => {
    navigate(`/login${search}`, { replace: true, state });
  };

  return (
    <AuthPage title={t("submit")}>
      <SignupFormCard
        serverError={serverError}
        onDismissError={() => setServerError(null)}
        onSubmit={handleSignup}
        onNavigateToLogin={handleNavigateToLogin}
      />
    </AuthPage>
  );
}
