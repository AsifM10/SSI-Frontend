/**
 * Centralized API Client for SSI Frontend (React JavaScript)
 * Uses the HttpOnly cookie session; a Bearer header only for a manual onboarding/dev token
 */

import axios from 'axios';
import { addCamelAliases } from './caseAliases.js';

// Detect API base URL from Vite environment variables or fallback to the live server
const getBaseUrl = () => {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  return '/api/v1';
};

export const API_BASE_URL = getBaseUrl();

// Manual token (registration onboarding token, or one set by hand in the dev console).
// Browser sessions use the HttpOnly 'apiKey' cookie only: a session key is never kept in
// script-readable storage. The manual token lives in memory and, so a page reload during
// registration does not lose it, in this tab's sessionStorage (cleared when the tab closes).
const MANUAL_TOKEN_KEY = 'ssi_manual_token';
// Keys older builds wrote to localStorage: session keys, and a cache of registrants' personal
// details. Removed on every load so neither lingers on a shared computer.
const LEGACY_TOKEN_KEYS = [
  'token', 'accessToken', 'refreshToken', 'ssi_auth_token', 'ssi_api_key', 'ssi_registered_agents_cache',
];

const readSessionToken = () => {
  try {
    return sessionStorage.getItem(MANUAL_TOKEN_KEY);
  } catch {
    return null;
  }
};

export const clearLegacyTokens = () => {
  try {
    LEGACY_TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    // storage unavailable
  }
};
clearLegacyTokens();

let manualToken = readSessionToken();
let onSessionExpiredCallback = null;

export const setManualAuthToken = (token) => {
  manualToken = token || null;
  try {
    if (manualToken) sessionStorage.setItem(MANUAL_TOKEN_KEY, manualToken);
    else sessionStorage.removeItem(MANUAL_TOKEN_KEY);
  } catch {
    // storage unavailable: the in-memory value still works for this page
  }
};

export const getManualAuthToken = () => manualToken;

export const setSessionExpiredHandler = (callback) => {
  onSessionExpiredCallback = callback;
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  withCredentials: true, // CRITICAL: Ensures browser sends HttpOnly 'apiKey' / session cookie
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest', // CRITICAL: Backend CSRF Protection
  },
});

// Request Interceptor: attach the manual (onboarding/dev) token if one is set
apiClient.interceptors.request.use(
  (config) => {
    if (!config.url || config.url === '/' || config.url === '') {
      console.warn("Prevented blank API call to root baseURL:", config);
      return Promise.reject(new Error("Empty API endpoint path is not allowed."));
    }
    // Only a manual token is sent as a header; normal sessions ride on the HttpOnly cookie.
    const token = manualToken;
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (!config.headers['X-Requested-With']) {
      config.headers['X-Requested-With'] = 'XMLHttpRequest';
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: add camelCase aliases and handle 401 session expiry
apiClient.interceptors.response.use(
  (response) => {
    // The API sends snake_case names; let camelCase readers find them too (see caseAliases.js)
    if (response.data && typeof response.data === 'object') addCamelAliases(response.data);

    // Tokens in responses are never adopted as the session credential: an API key a user creates
    // or rotates must not replace the browser's cookie session.
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const errorData = error.response?.data;

    // Handle session expiration
    if (status === 401) {
      if (
        errorData?.code === 'SESSION_EXPIRED' ||
        errorData?.code === 'INVALID_API_KEY' ||
        errorData?.message?.toLowerCase().includes('session has expired')
      ) {
        if (onSessionExpiredCallback) {
          onSessionExpiredCallback();
        }
      }
    }

    // Build standardized API error object
    const normalizedError = {
      success: false,
      status: status || error.response?.status,
      statusCode: status || error.response?.status,
      code: errorData?.code || `HTTP_${status || 'UNKNOWN'}`,
      message: errorData?.message || error.message || 'An unexpected network error occurred.',
      data: errorData?.data,
      note: errorData?.note,
      errors: errorData?.errors,
      details: errorData?.details,
      suggestedAction: errorData?.suggestedAction,
      response: error.response,
    };

    return Promise.reject(normalizedError);
  }
);

export default apiClient;
