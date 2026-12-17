import { useEffect, useRef, useState } from "react";
import { Button } from "antd";
import { AnimatePresence, motion } from "motion/react";
import { CheckOutlined } from "@ant-design/icons";

/**
 * An antd Button for actions that take a moment (issue, approve, send).
 * While the action runs it shows a spinner (and ignores repeat clicks). If the action
 * resolves to `true` it shows a check and `successLabel` for a moment; any other result
 * or a thrown error simply returns it to normal (the caller shows its own messages).
 * The action itself is never delayed by the animation.
 */
export default function ActionButton({ onAction, successLabel = "Done", children, icon, disabled, ...buttonProps }) {
  const [phase, setPhase] = useState("idle");
  const timer = useRef(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const run = async (e) => {
    if (phase === "busy") return;
    setPhase("busy");
    try {
      const result = await onAction?.(e);
      if (!alive.current) return;
      if (result !== true) {
        setPhase("idle");
        return;
      }
      setPhase("done");
      timer.current = setTimeout(() => alive.current && setPhase("idle"), 1400);
    } catch {
      if (alive.current) setPhase("idle");
    }
  };

  const done = phase === "done";

  return (
    <Button
      {...buttonProps}
      disabled={disabled || done}
      loading={phase === "busy"}
      icon={done ? null : icon}
      onClick={run}
      aria-live="polite"
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={done ? "done" : "label"}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.16 }}
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          {done ? (
            <>
              <CheckOutlined />
              {successLabel}
            </>
          ) : (
            children
          )}
        </motion.span>
      </AnimatePresence>
    </Button>
  );
}
