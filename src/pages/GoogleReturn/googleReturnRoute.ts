import { replace } from "react-router";
import { safeNextPath } from "../../utils/nextPath";
import { finishGoogleSignIn } from "../Login/loginRoute";

/**
 * Signs in here whoever the server let in, and takes them to where they were going. They
 * only see a page when there is something to say.
 */
export async function googleReturnLoader({ request }: { request: Request }) {
  const { searchParams } = new URL(request.url);
  const next = safeNextPath(searchParams.get("next"));
  const result = await finishGoogleSignIn(request.signal);
  const lostPassword = searchParams.get("password") === "gone";
  // Whoever still has a password did not lose it, whatever the address says.
  if (result.ok && !(lostPassword && !result.hasPassword)) return replace(next);
  return { result, next };
}
