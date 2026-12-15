import { Skeleton } from "antd";
import { motion } from "motion/react";

/** Shown for a moment while a signed-in page's code downloads. */
export default function PageLoading() {
  return (
    <motion.div
      role="status"
      aria-label="Loading"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.15, duration: 0.2 }}
      style={{ padding: 32, maxWidth: 960 }}
    >
      <Skeleton.Input active size="small" style={{ width: 220, marginBottom: 24 }} />
      <Skeleton active paragraph={{ rows: 6 }} />
    </motion.div>
  );
}
