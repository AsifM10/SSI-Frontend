import { useEffect, useRef } from "react";
import { animate, svg } from "animejs";
import "./ResultMark.css";

/**
 * The final result of a verification: a check (verified) or a cross (not verified)
 * that draws itself once with Anime.js. The words beside it carry the meaning,
 * so with reduced motion the mark is simply shown.
 */
export default function ResultMark({ verified, size = 56 }) {
  const ref = useRef(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const ring = svg.createDrawable(root.querySelector(".rmark-ring"));
    const paths = svg.createDrawable(root.querySelectorAll(".rmark-sign"));
    const a1 = animate(ring, { draw: ["0 0", "0 1"], duration: 420, ease: "outExpo" });
    const a2 = animate(paths, { draw: ["0 0", "0 1"], duration: 300, delay: 220, ease: "outQuad" });
    return () => {
      a1.revert();
      a2.revert();
    };
  }, [verified]);

  return (
    <svg
      ref={ref}
      className={`rmark ${verified ? "rmark--ok" : "rmark--bad"}`}
      width={size}
      height={size}
      viewBox="0 0 56 56"
      aria-hidden="true"
    >
      <circle className="rmark-fill" cx="28" cy="28" r="26" />
      <circle className="rmark-ring" cx="28" cy="28" r="26" />
      {verified ? (
        <path className="rmark-sign" d="M17 29 L25 37 L40 20" />
      ) : (
        <>
          <path className="rmark-sign" d="M20 20 L36 36" />
          <path className="rmark-sign" d="M36 20 L20 36" />
        </>
      )}
    </svg>
  );
}
