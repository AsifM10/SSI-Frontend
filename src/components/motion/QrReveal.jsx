import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/**
 * A new QR code opens from its centre, so it is clear the code changed.
 * `revealKey` should change whenever the code does (for example the invitation id).
 * With reduced motion it simply fades in.
 */
export default function QrReveal({ revealKey, children }) {
  const reduce = useReducedMotion();
  const hidden = reduce ? { opacity: 0 } : { opacity: 0, clipPath: "inset(50% 50% 50% 50% round 8px)" };
  const shown = reduce ? { opacity: 1 } : { opacity: 1, clipPath: "inset(0% 0% 0% 0% round 8px)" };

  return (
    <AnimatePresence mode="wait" initial>
      <motion.div
        key={revealKey}
        initial={hidden}
        animate={shown}
        exit={{ opacity: 0, transition: { duration: 0.12 } }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        style={{ display: "inline-block" }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
