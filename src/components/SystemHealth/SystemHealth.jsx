import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Button, Skeleton, Tag, Tooltip } from "antd";
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  ExclamationCircleOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { adminService } from "../../services/apiClient";
import { describeApiError } from "../../utils/apiErrors";

/**
 * Real status of every service, from GET /server/health (docs/system-health-checks-plan.md in
 * ssi-backend). The backend keeps a result for 15 seconds, so refreshing every 30 seconds while the
 * page is open costs little; "Check now" asks it to check again.
 */
export const REFRESH_MS = 30000;

const STATUS_VIEW = {
  up: { label: "Working", color: "success", icon: <CheckCircleOutlined /> },
  degraded: { label: "Problem", color: "warning", icon: <ExclamationCircleOutlined /> },
  down: { label: "Down", color: "error", icon: <CloseCircleOutlined /> },
  unknown: { label: "Not checked", color: "default", icon: <QuestionCircleOutlined /> },
};

const OVERALL_TEXT = {
  up: "All systems working",
  degraded: "Some optional services have problems",
  down: "A required service is down",
};

const formatTime = (iso) => (iso ? new Date(iso).toLocaleTimeString() : "—");

const formatUptime = (seconds) => {
  if (!Number.isFinite(seconds)) return null;
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

export const countProblems = (health) =>
  (health?.services || []).filter((s) => s.status === "down" || s.status === "degraded").length;

/** Loads health now and again every `intervalMs` while mounted. */
const useSystemHealth = (intervalMs) => {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);

  const load = useCallback(async (fresh = false) => {
    setLoading(true);
    try {
      const res = await adminService.getSystemHealth({ fresh });
      if (!mounted.current) return;
      setHealth(res?.data || null);
      setError(null);
    } catch (err) {
      if (mounted.current) setError(describeApiError(err, "Couldn't load system health."));
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    load();
    const timer = intervalMs ? setInterval(() => load(), intervalMs) : null;
    return () => {
      mounted.current = false;
      if (timer) clearInterval(timer);
    };
  }, [load, intervalMs]);

  return { health, error, loading, load };
};

const ServiceCard = ({ service }) => {
  const view = STATUS_VIEW[service.status] || STATUS_VIEW.unknown;
  const details = [
    service.version ? `Version ${service.version}` : null,
    Number.isFinite(service.latencyMs) && service.id !== "backend" ? `${service.latencyMs} ms` : null,
    service.id === "backend" ? `Running for ${formatUptime(service.uptimeSeconds)}` : null,
  ].filter(Boolean);

  return (
    <div className="infra-health-card">
      <div className="infra-health-header">
        <span className="infra-service-title">{service.name}</span>
        <Tag color={view.color} icon={view.icon} style={{ marginInlineEnd: 0 }}>
          {view.label}
        </Tag>
      </div>
      <div className="infra-health-desc">
        {service.reason || (service.status === "up" ? "Answering normally" : view.label)}
      </div>
      <div className="infra-health-meta">
        {details.join(" · ") || " "}
        {!service.required && (
          <Tooltip title="Only some features need this service, so a problem here doesn't stop the platform.">
            <span style={{ marginLeft: details.length ? 8 : 0 }}>Optional</span>
          </Tooltip>
        )}
      </div>
    </div>
  );
};

/** Infrastructure page: one card per service, "Check now", refreshes every 30 seconds. */
export const SystemHealthPanel = () => {
  const { health, error, loading, load } = useSystemHealth(REFRESH_MS);
  const overall = health?.overall;

  return (
    <div className="content-card animate-in-d1">
      <div className="issuance-subtab-toolbar">
        <div>
          <h2 className="issuance-subtab-title">System Health</h2>
          <p className="issuance-subtab-desc">
            Whether each service answers right now. Checked by the backend, refreshed every 30 seconds while this page is open.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "var(--text-muted)" }} aria-live="polite">
            Checked at {formatTime(health?.checkedAt ?? health?.checked_at)}
          </span>
          <Button onClick={() => load(true)} icon={<ReloadOutlined />} size="small" loading={loading}>
            Check now
          </Button>
        </div>
      </div>

      {error && <Alert type="error" showIcon title={error} style={{ marginBottom: 12 }} />}
      {overall && (
        <Alert
          type={overall === "up" ? "success" : overall === "down" ? "error" : "warning"}
          showIcon
          title={OVERALL_TEXT[overall] || overall}
          style={{ marginBottom: 12 }}
        />
      )}

      {!health && loading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : (
        <div className="infra-health-grid">
          {(health?.services || []).map((s) => (
            <ServiceCard key={s.id} service={s} />
          ))}
        </div>
      )}
    </div>
  );
};

/** Overview: one line with a link to the Infrastructure page. Loads once. */
export const SystemHealthSummary = () => {
  const { health, error } = useSystemHealth(0);
  if (error) {
    return (
      <Alert
        type="warning"
        showIcon
        title={<span>System health couldn't be loaded. <Link to="/admin-system">Open system health</Link></span>}
        style={{ marginBottom: 16 }}
      />
    );
  }
  if (!health) return null;
  const problems = countProblems(health);
  const type = health.overall === "up" ? "success" : health.overall === "down" ? "error" : "warning";
  const text = problems === 0 ? "All systems working" : `${problems} ${problems === 1 ? "problem" : "problems"} with system services`;
  return (
    <Alert
      type={type}
      showIcon
      title={<span>{text}. <Link to="/admin-system">View system health</Link></span>}
      style={{ marginBottom: 16 }}
    />
  );
};

export default SystemHealthPanel;
