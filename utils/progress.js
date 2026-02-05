function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function renderProgress(label, percent) {
  const pct = clamp(Math.round(percent), 0, 100);
  const total = 10;
  const filled = Math.round((pct / 100) * total);
  const bar = "#".repeat(filled) + "-".repeat(total - filled);
  return `${label} [${bar}] ${pct}%`;
}

module.exports = { renderProgress };
