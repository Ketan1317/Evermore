export function oauthMessage(error: string | null) {
  switch (error) {
    case "oauth-unavailable": return "This sign-in provider is unavailable.";
    case "oauth-expired": return "This sign-in request expired. Start again.";
    case "oauth-cancelled": return "Sign-in was cancelled.";
    case "link-required": return "An account already uses that email. Sign in with your usual method, then connect this provider in Profile.";
    case "provider-in-use": return "That provider account is connected to another Evermore account.";
    case "provider-email": return "Confirm your primary email with the provider before continuing.";
    case "oauth-session": return "The provider returned you to Evermore, but your session could not be restored. Open Evermore on its configured sign-in domain and try again.";
    case "oauth": return "Could not complete sign-in with the provider. Try again.";
    default: return "";
  }
}

export function authRedirect(value: string | null) {
  const origin = window.location.origin;
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\") || !URL.canParse(value, origin)) return "/practice";
  const url = new URL(value, origin);
  return url.origin === origin ? url.pathname + url.search + url.hash : "/practice";
}
