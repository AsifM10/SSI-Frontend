/**
 * Plain messages for backend answers that need more than "something failed".
 * `err` is the normalized error from services/api/client.js: { status, code, message }.
 */
const BY_CODE = {
  CRED_DEF_DEPRECATED:
    "This template has been retired. Use the current template for this kind of document.",
  REVOCATION_CHECK_UNAVAILABLE:
    "We couldn't check whether this document was cancelled. That doesn't mean it is valid. Try again shortly.",
  HOLDER_NOT_CONNECTED: "This person isn't connected to you yet.",
  CREDENTIAL_REQUEST_ALREADY_ACTIVE: "There is already an open request for this document.",
  BROWSER_SESSION_REQUIRED: "Add-ons can only be managed after signing in to the portal.",
  PLUGIN_STOPPED: "This add-on was stopped. Make a new one.",
  TOO_MANY_PLUGINS: "You have the most add-ons allowed. Stop one first.",
};

/**
 * Backend and agent messages that are too technical to show as they are.
 * Checked in order; the first match wins.
 */
const BY_TEXT = [
  [/connection\s+\S+\s+not ready|connection.*not (yet )?active/i, "This connection isn't ready yet. Wait until the person finishes connecting, then try again."],
  [/timed? ?out|timeout/i, "This took too long. Try again."],
  [/not authori[sz]ed|forbidden/i, "You don't have permission to do this."],
  [/ECONNREFUSED|ENOTFOUND|socket hang up|network error/i, "Cannot reach the server. Check your connection and try again."],
];

const plainText = (text) => {
  if (!text) return text;
  const hit = BY_TEXT.find(([pattern]) => pattern.test(text));
  return hit ? hit[1] : text;
};

export const describeApiError = (err, fallback = "Something went wrong. Try again.") => {
  if (!err) return fallback;
  if (err.code && BY_CODE[err.code]) return BY_CODE[err.code];

  const status = err.status || err.statusCode;
  if (status === 502) return "The service that handles documents isn't answering right now. Try again later.";
  if (status === 404) return "This record no longer exists. It may have finished or been removed.";
  if (status === 409 && err.message) return plainText(err.message);
  if (status === 400 && err.message) return plainText(err.message);
  if (status === 503) return "The service is busy right now. Try again shortly.";
  // client.js marks "no answer at all" with code HTTP_UNKNOWN
  if (!status && (err.code === "HTTP_UNKNOWN" || !err.message)) {
    return "Cannot reach the server. Check your connection and try again.";
  }
  return plainText(err.message) || fallback;
};

/** True when a "save document" answer means the document hasn't arrived yet. */
export const isWaitingForCredential = (res) => {
  const state = res?.data?.state || res?.state;
  return state === "request-sent";
};

export default describeApiError;
