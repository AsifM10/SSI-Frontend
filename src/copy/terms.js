/**
 * Words the portal shows to people. Technical names (issuer, holder, verifier, DID,
 * schema, credential definition) stay in code, routes, roles and API calls; screens
 * use the plain words below so the same thing is called the same everywhere.
 */

/** What each role is called on screen. Keys are the role values from the backend. */
export const ROLE_LABELS = {
  admin: "Administrator",
  issuer: "Issuing organization",
  holder: "Individual",
  verifier: "Verifying organization",
};

/** Name of each role's portal, used in page titles. */
export const PORTAL_NAMES = {
  admin: "Administration",
  issuer: "Issuing organization",
  holder: "My Digital ID",
  verifier: "Verifying organization",
};

/**
 * One-word labels for the sign-in tabs and the role picture, where space is tight. The full
 * name (ROLE_LABELS) is shown next to them, e.g. "Sign in  [Issuing organization]".
 */
export const ROLE_TABS = {
  issuer: "Issuing",
  holder: "Individual",
  verifier: "Verifying",
  admin: "Admin",
};

export const roleLabel = (role) => ROLE_LABELS[String(role || "").toLowerCase()] || "User";

/** Page title in the form "Portal • Page". */
export const pageTitle = (role, page) => {
  const portal = PORTAL_NAMES[String(role || "").toLowerCase()];
  return portal && page ? `${portal} • ${page}` : page || portal || "Digital ID";
};

/** Shared nouns, singular and plural, for consistent wording across screens. */
export const TERMS = {
  document: "digital document",
  documents: "digital documents",
  template: "document template",
  templates: "document templates",
  issuingSetup: "issuing setup",
  verificationRequest: "verification request",
  verificationRequests: "verification requests",
  idAddress: "digital identity address",
  wallet: "digital identity wallet",
  connection: "connection",
  connectionRequest: "connection request",
  issuingOrg: "issuing organization",
  verifyingOrg: "verifying organization",
};
