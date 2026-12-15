/*
 * Adapted from motion-primitives (components/core/animated-group.tsx).
 * Copyright (c) 2024 ibelick. MIT License. See THIRD_PARTY_NOTICES.md.
 * Changes: plain JavaScript, one preset, stagger capped so long lists never wait.
 */
import { Children } from "react";
import { motion } from "motion/react";

const MAX_STAGGERED = 8;

/** Items that appear together as a list arrive in a short stagger (at most ~0.3s in total). */
export default function AnimatedGroup({ children, className, as = "div", itemAs = "div", itemClassName }) {
  const Group = motion[as] || motion.div;
  const Item = motion[itemAs] || motion.div;

  return (
    <Group
      className={className}
      initial="hidden"
      animate="visible"
      variants={{ visible: { transition: { staggerChildren: 0.04 } } }}
    >
      {Children.map(children, (child, i) =>
        child == null ? null : (
          <Item
            className={itemClassName}
            variants={{
              hidden: { opacity: 0, y: i < MAX_STAGGERED ? 8 : 0 },
              visible: { opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.16, 1, 0.3, 1] } },
            }}
          >
            {child}
          </Item>
        )
      )}
    </Group>
  );
}
