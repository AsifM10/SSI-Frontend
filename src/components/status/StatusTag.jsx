import { AnimatePresence, motion } from "motion/react";
import {
  CheckCircleFilled,
  ClockCircleFilled,
  CloseCircleFilled,
  MinusCircleFilled,
  SyncOutlined,
} from "@ant-design/icons";
import "./StatusTag.css";

/*
 * One look per meaning, everywhere in the portal:
 *   ok      valid, verified, issued, active
 *   warn    waiting, pending, offered
 *   bad     cancelled, failed, not verified, declined
 *   info    in progress, details received
 *   neutral stopped, retired, unknown
 * Each tone has its own icon too, so status never depends on colour alone.
 */
const ICONS = {
  ok: <CheckCircleFilled />,
  warn: <ClockCircleFilled />,
  bad: <CloseCircleFilled />,
  info: <SyncOutlined />,
  neutral: <MinusCircleFilled />,
};

export default function StatusTag({ tone = "neutral", label, title, className = "" }) {
  return (
    <span className={`status-tag status-tag--${tone} ${className}`} title={title}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={`${tone}:${label}`}
          className="status-tag__inner"
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        >
          <span className="status-tag__icon" aria-hidden="true">
            {ICONS[tone] || ICONS.neutral}
          </span>
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
