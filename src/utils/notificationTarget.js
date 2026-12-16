/**
 * Where a notification leads when it is clicked: the page that shows the thing it is about,
 * so nobody has to find it by hand. Messages open the conversation itself.
 */

const pick = (obj, ...keys) => {
  for (const k of keys) if (obj?.[k]) return String(obj[k]);
  return null;
};

const payloadOf = (n) => {
  const p = n?.payload ?? n?.data;
  if (typeof p === "string") {
    try {
      return JSON.parse(p);
    } catch {
      return {};
    }
  }
  return p || {};
};

export const notificationTarget = (role, n) => {
  const r = String(role || "").toLowerCase();
  const type = String(n?.type || "").toLowerCase();
  const p = payloadOf(n);
  const state = String(p.normalized_state || p.normalizedState || p.state || "").toUpperCase();
  const connectionId = pick(p, "connection_id", "connectionId");

  if (type === "basicmessage") {
    return connectionId ? `/messages?connection=${encodeURIComponent(connectionId)}` : "/messages";
  }
  if (type.startsWith("connection")) {
    return { issuer: "/issuer-connections", holder: "/holder-connections", verifier: "/verifier-connections" }[r]
      || "/notifications";
  }
  if (type.startsWith("credential") || type === "revocation") {
    if (r === "issuer") return "/issuer-issuance";
    if (r === "holder") {
      // An offer still waiting for an answer lives with the offers; anything else is in the wallet.
      return state.startsWith("OFFER") ? "/holder-offers" : "/holder-credentials";
    }
  }
  if (type.startsWith("proof") || type.startsWith("present")) {
    if (r === "verifier") return "/verifier-proof-requests";
    if (r === "holder") return "/holder-proofs";
  }
  return "/notifications";
};

export default notificationTarget;
