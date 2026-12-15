import { useEffect } from "react";
import { notification } from "antd";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  fetchNotifications,
  markNotificationRead,
  selectNotifications,
  selectNotificationsLoaded,
} from "../../store/slices/notificationsSlice";
import { selectUser } from "../../store/slices/authSlice";
import { stripLeadingEmoji } from "../../utils/helpers";

const POLL_MS = 30000;
const MAX_TOASTS = 3;

// Kept outside the component: every page mounts its own layout.
let seenIds = null;
let seenUserId = null;

const TARGETS = {
  issuer: { connection: "/issuer-connections", credential: "/issuer-issuance", credential_request: "/issuer-issuance" },
  holder: { connection: "/holder-connections", credential: "/holder-offers", proof: "/holder-proofs" },
  verifier: { connection: "/verifier-connections", proof: "/verifier-proof-requests" },
};

const targetFor = (role, type = "") => {
  if (type === "basicmessage") return "/messages";
  const key = type.startsWith("connection") ? "connection" : type.startsWith("present") ? "proof" : type;
  return TARGETS[role]?.[key] || "/notifications";
};

const NotificationToaster = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const items = useSelector(selectNotifications);
  const loaded = useSelector(selectNotificationsLoaded);
  const user = useSelector(selectUser);
  const [api, contextHolder] = notification.useNotification({ maxCount: MAX_TOASTS + 1 });
  const userId = user?.id || user?.userId || null;
  const role = String(user?.role || "").toLowerCase();

  useEffect(() => {
    if (!userId) return undefined;
    dispatch(fetchNotifications());
    const timer = setInterval(() => dispatch(fetchNotifications()), POLL_MS);
    return () => clearInterval(timer);
  }, [dispatch, userId]);

  useEffect(() => {
    if (!loaded || !userId) return;
    // The first list after sign-in is history, not news.
    if (!seenIds || seenUserId !== userId) {
      seenIds = new Set(items.map((n) => n.id));
      seenUserId = userId;
      return;
    }
    const fresh = items.filter((n) => !seenIds.has(n.id) && !n.isRead);
    items.forEach((n) => seenIds.add(n.id));
    fresh.slice(0, MAX_TOASTS).forEach((n) => {
      api.info({
        key: n.id,
        title: stripLeadingEmoji(n.title) || "Notification",
        description: n.message,
        placement: "topRight",
        duration: 6,
        style: { cursor: "pointer" },
        onClick: () => {
          api.destroy(n.id);
          dispatch(markNotificationRead(n.id));
          navigate(targetFor(role, n.type));
        },
      });
    });
    if (fresh.length > MAX_TOASTS) {
      api.info({
        key: "more-notifications",
        title: `${fresh.length - MAX_TOASTS} more notifications`,
        placement: "topRight",
        onClick: () => navigate("/notifications"),
      });
    }
  }, [items, loaded, userId, role, api, dispatch, navigate]);

  return contextHolder;
};

export default NotificationToaster;
