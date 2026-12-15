/*
 * Bar chart in the style of Bklit UI charts (bklit/bklit-ui, MIT License, see
 * THIRD_PARTY_NOTICES.md): d3 scales for layout, Motion for the bar growth,
 * light grid, one colour, value tooltip. Written for this portal; no Bklit code copied.
 */
import { useId, useMemo, useState } from "react";
import { scaleBand, scaleLinear } from "d3-scale";
import { max } from "d3-array";
import { motion } from "motion/react";
import useElementWidth from "./useElementWidth";
import "./charts.css";

const M = { top: 12, right: 8, bottom: 28, left: 36 };

/**
 * data:   [{ label, value }] from real API results only
 * height: chart height in px
 * Empty or all-zero data shows a plain message instead of an empty axis.
 */
export default function BarChart({ data = [], height = 200, label = "Chart", valueLabel = "value", emptyText = "Nothing to show yet." }) {
  const [ref, width] = useElementWidth();
  const [hover, setHover] = useState(null);
  const titleId = useId();

  const top = max(data, (d) => d.value) || 0;
  const innerW = Math.max(0, width - M.left - M.right);
  const innerH = height - M.top - M.bottom;

  const x = useMemo(() => scaleBand().domain(data.map((d) => d.label)).range([0, innerW]).padding(0.32), [data, innerW]);
  const y = useMemo(() => scaleLinear().domain([0, Math.max(1, top)]).nice(4).range([innerH, 0]), [top, innerH]);
  const ticks = y.ticks(4).filter(Number.isInteger);

  // The measured wrapper is always rendered, so the width is known once data arrives.
  const empty = !data.length || top === 0;

  return (
    <div ref={ref} className={empty ? "chart chart-empty" : "chart"} style={{ height }}>
      {empty && emptyText}
      {!empty && width > 0 && (
        <svg width={width} height={height} role="img" aria-labelledby={titleId}>
          <title id={titleId}>
            {label}: {data.map((d) => `${d.label} ${d.value}`).join(", ")}
          </title>
          <g transform={`translate(${M.left},${M.top})`}>
            {ticks.map((t) => (
              <g key={t} transform={`translate(0,${y(t)})`}>
                <line className="chart-grid" x1={0} x2={innerW} />
                <text className="chart-tick" x={-8} dy="0.32em" textAnchor="end">
                  {t}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const h = innerH - y(d.value);
              return (
                <g key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <rect x={x(d.label) - 4} y={0} width={x.bandwidth() + 8} height={innerH} fill="transparent" />
                  <motion.rect
                    className={`chart-bar ${hover === i ? "is-hover" : ""}`}
                    x={x(d.label)}
                    width={x.bandwidth()}
                    rx={4}
                    initial={{ height: 0, y: innerH }}
                    animate={{ height: h, y: y(d.value) }}
                    transition={{ duration: 0.5, delay: Math.min(i, 8) * 0.03, ease: [0.16, 1, 0.3, 1] }}
                  />
                  <text className="chart-tick" x={x(d.label) + x.bandwidth() / 2} y={innerH + 18} textAnchor="middle">
                    {d.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      )}
      {!empty && hover != null && data[hover] && width > 0 && (
        <div
          className="chart-tooltip"
          style={{ left: M.left + x(data[hover].label) + x.bandwidth() / 2, top: M.top + y(data[hover].value) }}
        >
          <strong>{data[hover].value}</strong> {valueLabel}
          <span>{data[hover].label}</span>
        </div>
      )}
    </div>
  );
}
