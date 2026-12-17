// Contact phone numbers: one rule for registration, profile updates and admin edits.
//
// Accepted (spaces, dashes, dots and brackets are ignored):
//   - an Indian mobile number: 10 digits starting 6-9, optionally written with +91, 91 or 0 in front
//   - any other country as "+" and the country code: 8 to 15 digits in all (ITU E.164)
// Stored as E.164, e.g. "+919876543210", so the same number is never saved in two spellings.
// The backend has the same rule in ssi-backend/src/utils/phone.js: keep the two in step.

export const PHONE_RULE_MESSAGE =
  'Enter a valid mobile number: 10 digits starting 6-9 (India), or + and the country code for other countries.';

const INDIAN_MOBILE = /^[6-9]\d{9}$/;

/**
 * @param {unknown} raw
 * @returns {{ ok: true, value: string } | { ok: false, message: string }}
 */
export const normalizePhone = (raw) => {
  if (typeof raw !== 'string' && typeof raw !== 'number') return { ok: false, message: PHONE_RULE_MESSAGE };
  const compact = String(raw).trim().replace(/[\s\-.()]/g, '');
  if (!compact) return { ok: false, message: PHONE_RULE_MESSAGE };

  if (compact.startsWith('+')) {
    const digits = compact.slice(1);
    if (!/^[1-9]\d{7,14}$/.test(digits)) return { ok: false, message: PHONE_RULE_MESSAGE };
    if (digits.startsWith('91') && !INDIAN_MOBILE.test(digits.slice(2))) {
      return { ok: false, message: 'An Indian mobile number has 10 digits after +91 and starts with 6, 7, 8 or 9.' };
    }
    return { ok: true, value: `+${digits}` };
  }

  if (!/^\d+$/.test(compact)) return { ok: false, message: PHONE_RULE_MESSAGE };
  let national = compact;
  if (national.length === 12 && national.startsWith('91')) national = national.slice(2);
  else if (national.length === 11 && national.startsWith('0')) national = national.slice(1);
  if (!INDIAN_MOBILE.test(national)) return { ok: false, message: PHONE_RULE_MESSAGE };
  return { ok: true, value: `+91${national}` };
};

export default normalizePhone;

/** antd Form rule: optional phone, checked with the same rule as the backend. */
export const phoneFormRule = {
  validator: (_, value) => {
    if (value === undefined || value === null || String(value).trim() === "") return Promise.resolve();
    const phone = normalizePhone(value);
    return phone.ok ? Promise.resolve() : Promise.reject(new Error(phone.message));
  },
};
