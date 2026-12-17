import { setManualAuthToken, clearLegacyTokens } from "../services/api/client";

// The session itself is the HttpOnly cookie set by the backend, which also applies the
// inactivity timeout. The browser keeps only the signed-in user's profile, for the UI.

// Account data this and older builds cached in localStorage ("loginTime" came from an old
// client-side timer); removed on sign-out so it does not outlive the session on a shared computer.
const USER_SCOPED_KEYS = ["user", "loginTime", "active_portal", "ssi_registered_agents_cache"];

export const saveSession = (user) => {
    localStorage.setItem("user", JSON.stringify(user));
};

export const clearSession = () => {
    try {
        USER_SCOPED_KEYS.forEach((k) => localStorage.removeItem(k));
    } catch {
        // storage unavailable
    }
    clearLegacyTokens();
    setManualAuthToken(null);
};

