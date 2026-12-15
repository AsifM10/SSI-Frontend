/*
 * Adapted from motion-primitives (components/core/animated-number.tsx).
 * Copyright (c) 2024 ibelick. MIT License. See THIRD_PARTY_NOTICES.md.
 * Changes: plain JavaScript, fixed element, no Tailwind, honours reduced motion.
 */
import { useEffect } from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";

/**
 * Counts to a new value when real data changes, so a changed figure is noticed.
 * Starts from the value itself on first render: numbers never count up from zero on load.
 */
export default function AnimatedNumber({ value, className, format = (n) => Math.round(n).toLocaleString() }) {
  const reduce = useReducedMotion();
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const spring = useSpring(target, { stiffness: 220, damping: 30, mass: 0.6 });
  const display = useTransform(spring, (current) => format(current));

  useEffect(() => {
    if (reduce) spring.jump(target);
    else spring.set(target);
  }, [spring, target, reduce]);

  return (
    <motion.span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {display}
    </motion.span>
  );
}
