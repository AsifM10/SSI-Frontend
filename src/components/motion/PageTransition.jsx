import { motion } from "motion/react";
import { useLocation } from "react-router-dom";

/**
 * Page content arrives with a short fade and a 6px rise. It never delays
 * interaction: the content is clickable from the first frame.
 * With "reduce motion" on, only the fade remains (see MotionConfig in App.jsx).
 */
export default function PageTransition({ children, className }) {
  const { pathname } = useLocation();
  return (
    <motion.div
      key={pathname}
      className={className}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}
