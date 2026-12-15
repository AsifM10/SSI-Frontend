import AnimatedNumber from "../../motion/AnimatedNumber";
import "./StatCard.css";

// Titles arrive in capitals from older pages; show them in sentence case.
const sentenceCase = (text) => {
  if (typeof text !== "string" || text !== text.toUpperCase()) return text;
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

const formatIN = (n) => Math.round(n).toLocaleString("en-IN");

// Numbers count to their new value when live data changes; text values show as they are.
const formatValue = (value) => {
  const n = Number(value);
  if (value === null || value === undefined || value === "" || !Number.isFinite(n)) return value ?? "–";
  return <AnimatedNumber value={n} format={formatIN} />;
};

const StatCard = ({ title, value, label, sub, accent }) => (
  <div className="stat-card">
    <div className="stat-card-head">
      <span className="stat-card-title">{sentenceCase(title)}</span>
      {accent?.icon && (
        <span className="stat-card-icon" aria-hidden="true">
          {accent.icon}
        </span>
      )}
    </div>
    <strong className="stat-card-value">{formatValue(value)}</strong>
    {label && <span className="stat-card-label">{label}</span>}
    {sub}
  </div>
);

export default StatCard;
