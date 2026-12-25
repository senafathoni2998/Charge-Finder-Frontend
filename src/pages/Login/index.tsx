import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { AuthPage } from "../../components";
import type { LoginValues } from "../../forms/schemas";
import { getRememberedLoginEmail } from "./loginStorage";
import { loginRequest } from "./loginRoute";
import { consumeSessionMessage } from "../../utils/session";
import LoginFormCard from "./components/LoginFormCard";

// Login page container. The form state lives in LoginFormCard (react-hook-form);
// this page owns the submit side-effects (API call). Once somebody is signed in,
// RedirectIfAuth takes them on.
export default function ChargeFinderLoginPage() {
  const navigate = useNavigate();
  const { search, state } = useLocation();

  const [serverError, setServerError] = useState<string | null>(null);
  const [notice] = useState(consumeSessionMessage);
  // Empty, not a demo address. Prefilling credentials that belong to nobody
  // guaranteed a failed first sign-in for every returning user.
  const [defaultEmail] = useState(() => getRememberedLoginEmail() ?? "");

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

  return (
    <AuthPage>
      <LoginFormCard
        defaultEmail={defaultEmail}
        notice={notice}
        serverError={serverError}
        onDismissError={() => setServerError(null)}
        onSubmit={handleLogin}
        onNavigateToSignup={handleNavigateToSignup}
      />
    </AuthPage>
  );
}
