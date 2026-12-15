/**
 * The backend sends every field name in snake_case (see ssi-backend utils/caseConvention.js).
 * Much of this frontend was written for camelCase names. addCamelAliases() gives each
 * snake_case key a camelCase twin so both spellings can be read.
 *
 * The twins are non-enumerable: Object.keys, spreads, JSON.stringify and table/description
 * renderers that list every field never see them, so nothing appears twice and nothing is
 * sent back to the server twice.
 *
 * Content that is not ours to rename is left exactly as received, using the same rules as the
 * backend: DIDComm and AnonCreds structures, and maps keyed by credential attribute names.
 */

const VERBATIM_KEYS = new Set([
  "invitation", "invitation_json", "oob_invitation", "did_doc", "diddoc", "service", "services",
  "by_format", "pres_request", "pres", "presentation", "presentation_request", "proof_request", "proof_data",
  "cred_offer", "cred_proposal", "cred_preview", "cred_request", "cred_issue",
  "credential_proposal_dict", "credential_offer_dict", "credential_request_metadata", "credential", "raw",
  "schema", "credential_definition", "revocation_registry", "revocation_registry_definition", "rev_reg_def",
  "rev_reg", "revocation_list", "resolution_metadata", "schema_metadata", "credential_definition_metadata",
  "revocation_registry_metadata",
  "satisfied_predicates", "requested_predicates",
]);
const VERBATIM_SUFFIXES = ["attributes", "attrs", "inputs", "values", "claims", "_dict"];

// Stored names that are not the plain camelCase of their snake_case form
const SPECIAL_ALIASES = { credential_issuer_domain: "CredentialIssuerDomain" };

const isVerbatim = (key) =>
  VERBATIM_KEYS.has(key) || VERBATIM_SUFFIXES.some((s) => key === s || key.endsWith(s));

const toCamel = (key) =>
  /^[a-z][a-z0-9]*(_[a-z0-9]+)+$/.test(key) ? key.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()) : null;

const isPlain = (v) => {
  if (!v || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

export function addCamelAliases(value, seen = new WeakSet()) {
  if (Array.isArray(value)) {
    value.forEach((item) => addCamelAliases(item, seen));
    return value;
  }
  if (!isPlain(value) || seen.has(value)) return value;
  seen.add(value);

  for (const key of Object.keys(value)) {
    const child = value[key];
    if (!isVerbatim(key)) addCamelAliases(child, seen);

    const alias = SPECIAL_ALIASES[key] || toCamel(key);
    if (!alias || Object.prototype.hasOwnProperty.call(value, alias)) continue;
    Object.defineProperty(value, alias, {
      value: child,
      enumerable: false,
      writable: true,
      configurable: true,
    });
  }
  return value;
}

export default addCamelAliases;
