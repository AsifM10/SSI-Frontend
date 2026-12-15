/*
 * Adapted from motion-primitives (components/core/transition-panel.tsx).
 * Copyright (c) 2024 ibelick. MIT License. See THIRD_PARTY_NOTICES.md.
 * Changes: plain JavaScript, no Tailwind, keyed by a string, default variants.
 */
import { AnimatePresence, motion } from "motion/react";

const DEFAULT_VARIANTS = {
  enter: { opacity: 0, y: 6 },
  center: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

/**
 * Swaps panels (tab contents, wizard steps) with a quick cross-fade.
 * `activeKey` picks the child whose `key` matches; the leaving panel exits faster
 * than the new one arrives, so the change never feels like a wait.
 */
export default function TransitionPanel({ activeKey, children, className, variants = DEFAULT_VARIANTS }) {
  const panels = Array.isArray(children) ? children : [children];
  const active = panels.find((child) => child && String(child.key) === String(activeKey)) ?? null;

  return (
    <div className={className} style={{ position: "relative" }}>
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          key={String(activeKey)}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {active}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
