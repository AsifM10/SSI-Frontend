import { Fragment } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckOutlined, CloseOutlined } from "@ant-design/icons";
import "./VerificationProgress.css";

/**
 * Shows where a verification stands, one step at a time.
 *
 * steps:   [{ key, label, hint }]
 * current: index of the step in progress (steps before it are done)
 * outcome: "pending" | "success" | "failed"; once finished, the last step shows the result
 *
 * Connecting is its own step, so a successful connection never reads as a successful verification.
 */
export default function VerificationProgress({ steps, current = 0, outcome = "pending", className = "" }) {
  const reduce = useReducedMotion();
  const lastIndex = steps.length - 1;

  const stateOf = (i) => {
    if (outcome === "success") return "done";
    if (outcome === "failed") {
      if (i < current) return "done";
      if (i === current || i === lastIndex) return "failed";
      return "todo";
    }
    if (i < current) return "done";
    if (i === current) return "active";
    return "todo";
  };

  return (
    <ol className={`vprog ${className}`} aria-label="Verification progress">
      {steps.map((step, i) => {
        const state = stateOf(i);
        return (
          <Fragment key={step.key}>
            <li className={`vprog__step vprog__step--${state}`} aria-current={state === "active" ? "step" : undefined}>
              <span className="vprog__dot" aria-hidden="true">
                {state === "done" && (
                  <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.22 }}>
                    <CheckOutlined />
                  </motion.span>
                )}
                {state === "failed" && (
                  <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.22 }}>
                    <CloseOutlined />
                  </motion.span>
                )}
                {state === "active" && !reduce && (
                  <motion.span
                    className="vprog__pulse"
                    animate={{ opacity: [0.55, 0.15, 0.55] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
                  />
                )}
              </span>
              <span className="vprog__text">
                <span className="vprog__label">{step.label}</span>
                {step.hint && <span className="vprog__hint">{step.hint}</span>}
              </span>
              <span className="sr-only">
                {state === "done" ? "done" : state === "failed" ? "failed" : state === "active" ? "in progress" : "not started"}
              </span>
            </li>
            {i < lastIndex && (
              <li className="vprog__bar" aria-hidden="true">
                <motion.span
                  className="vprog__bar-fill"
                  initial={false}
                  animate={{ scaleX: stateOf(i) === "done" && stateOf(i + 1) !== "todo" ? 1 : 0 }}
                  transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                />
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}
