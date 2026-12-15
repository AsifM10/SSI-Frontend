import { setManualAuthToken, clearLegacyTokens } from "../services/api/client";

// The session itself is the HttpOnly cookie set by the backend. The browser keeps only the
// signed-in user's profile (for the UI) and when they signed in (for the client-side timeout).
export const SESSION_TIME = 30 * 60 * 1000; // 30 minutes

// Account data older builds cached in localStorage; removed on sign-out so it does not
// outlive the session on a shared computer.
const USER_SCOPED_KEYS = ["user", "loginTime", "active_portal", "ssi_registered_agents_cache"];

export const saveSession = (user) => {
    localStorage.setItem("user", JSON.stringify(user));
    localStorage.setItem("loginTime", Date.now().toString());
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

export const isSessionExpired = () => {
    const loginTime = localStorage.getItem("loginTime");
    if (!loginTime) {
        return true;
    }
    return (Date.now() - Number(loginTime)) > SESSION_TIME;
};
