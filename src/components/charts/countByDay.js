/**
 * Counts records per calendar day for the last `days` days (today included),
 * using the first date field found on each record. Records without a date are skipped.
 */
export default function countByDay(records = [], days = 14, fields = ["created_at", "createdAt", "updated_at"]) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  const buckets = Array.from({ length: days }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { date: d, label: d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }), value: 0 };
  });

  for (const r of records) {
    const raw = fields.map((f) => r?.[f]).find(Boolean);
    if (!raw) continue;
    const t = new Date(raw);
    if (Number.isNaN(t.getTime())) continue;
    const idx = Math.floor((t - start) / 86400000);
    if (idx >= 0 && idx < days) buckets[idx].value += 1;
  }
  return buckets;
}
