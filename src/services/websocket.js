/**
 * WebSocket Client for SSI Backend (/ws)
 * Real-time event streaming for connections, credential offers, proofs, basicmessages & notifications.
 */

import { store } from "../store/store";
import { fetchNotifications } from "../store/slices/notificationsSlice";
import { addIncomingMessage } from "../store/slices/messagingSlice";
import { fetchConnectionsList } from "../store/slices/connectionsSlice";
import { fetchStoredCredentials, fetchCredentialOffers } from "../store/slices/holderSlice";
import { fetchVerifications } from "../store/slices/verifierSlice";

class SSIWebSocketClient {
  constructor() {
    this.ws = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 10;
    this.baseDelay = 2000;
    this.isConnected = false;
    this.listeners = new Map();
    this.user = null;
    this.pendingKinds = new Set();
    this.refreshTimer = null;
  }

  getWebSocketUrl() {
    const apiBase = import.meta.env.VITE_API_BASE_URL || "";
    if (/^https?:\/\//i.test(apiBase)) {
      const parsed = new URL(apiBase);
      return `${parsed.protocol === "https:" ? "wss:" : "ws:"}//${parsed.host}/ws`;
    }
    // Same origin: the dev server (and any reverse proxy) forwards /ws to the backend.
    const loc = window.location;
    return `${loc.protocol === "https:" ? "wss:" : "ws:"}//${loc.host}/ws`;
  }

  connect(user = null) {
    if (user) {
      this.user = user;
    }

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const wsUrl = this.getWebSocketUrl();
    try {
      // Same-origin socket: the browser sends the HttpOnly session cookie with the handshake,
      // so no key is put in the URL or the Sec-WebSocket-Protocol header.
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        this.reconnectAttempts = 0;
        console.log(`[WebSocket] Connected to ${wsUrl}`);
        this.emit("status", { connected: true });
      };

      this.ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          this.handleIncomingEvent(payload);
        } catch (err) {
          console.warn("[WebSocket] Failed to parse message:", event.data, err);
        }
      };

      this.ws.onerror = (err) => {
        console.warn("[WebSocket] Connection error:", err);
      };

      this.ws.onclose = (event) => {
        this.isConnected = false;
        this.emit("status", { connected: false, code: event.code, reason: event.reason });
        console.log(`[WebSocket] Disconnected (code ${event.code}). Attempting reconnect...`);
        this.scheduleReconnect();
      };
    } catch (err) {
      console.warn("[WebSocket] Setup failed:", err);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.warn("[WebSocket] Maximum reconnect attempts reached. Stopping.");
      return;
    }

    const delay = Math.min(this.baseDelay * Math.pow(1.5, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, delay);
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.pendingKinds = new Set();
    this.reconnectAttempts = 0;
    this.user = null;
    if (this.ws) {
      // A deliberate close must not trigger the reconnect in onclose
      this.ws.onclose = null;
      this.ws.onerror = null;
      try {
        this.ws.close(1000, "Normal closure by user");
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.isConnected = false;
    this.emit("status", { connected: false });
  }

  handleIncomingEvent(payload) {
    if (!payload) return;

    // Connected handshake
    if (payload.event === "connected") {
      console.log("[WebSocket] Handshake acknowledged by backend:", payload.message);
      this.emit("connected", payload);
      return;
    }

    const topic = String(payload.topic || payload.type || payload.event || "").toLowerCase();
    const data = payload.data || payload;

    // Dispatches to listeners
    this.emit(topic, payload);
    this.emit("*", payload);

    // The backend sends both raw agent topics ("connections", "issue_credential_v2_0") and its
    // own events ("connection:active", "credential:request_received").
    const kind = /^(connections?|didexchange|out_of_band|qr)\b/.test(topic) ? "connection"
      : /^basicmessages?\b/.test(topic) ? "message"
      : /^(issue_credential|credentials?|credential_request)/.test(topic) ? "credential"
      : /^(present_proof|proofs?)/.test(topic) ? "proof"
      : /^notifications?/.test(topic) ? "notification"
      : null;
    if (!kind) return;

    if (kind === "message" && data.connection_id) {
      store.dispatch(
        addIncomingMessage({
          id: data.message_id || data.id || `msg-${Date.now()}`,
          connection_id: data.connection_id,
          content: data.content || data.message || "",
          sent_time: data.sent_time || new Date().toISOString(),
          // The agent also reports messages this account sent (state "sent")
          direction: data.state === "sent" ? "outgoing" : "incoming",
          state: data.state || "received",
        })
      );
    }

    this.scheduleRefresh(kind);
  }

  // Several events arrive for one change: reload once, from the server.
  scheduleRefresh(kind) {
    this.pendingKinds.add(kind);
    if (this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      const kinds = this.pendingKinds;
      this.pendingKinds = new Set();
      this.refreshTimer = null;
      const role = String(this.user?.role || "").toLowerCase();

      store.dispatch(fetchNotifications());
      if (kinds.has("connection")) store.dispatch(fetchConnectionsList());
      if (kinds.has("credential") && role === "holder") {
        store.dispatch(fetchStoredCredentials());
        store.dispatch(fetchCredentialOffers());
      }
      if (kinds.has("proof") && role === "verifier") store.dispatch(fetchVerifications());
      this.emit("refresh", { kinds: [...kinds] });
    }, 800);
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      for (const cb of this.listeners.get(event)) {
        try {
          cb(data);
        } catch (e) {
          console.warn(`[WebSocket] Listener error on event '${event}':`, e);
        }
      }
    }
  }
}

export const websocketClient = new SSIWebSocketClient();
export default websocketClient;
