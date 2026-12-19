type SocialViews = {
  views: number | null;
  paired_views: number | null;
  paired_visitors: number;
  paired_days: number;
};

function visitRate(visitors: number, views: number | null) {
  if (!views) return '—';
  const percent = 100 * visitors / views;
  if (percent > 0 && percent < 0.01) return '<0.01%';
  return percent.toFixed(2) + '%';
}

// Overall follows the visible totals. Only the matched rate uses complete reporting days.
export function socialVisitRates(visitors: number, stats: SocialViews) {
  const matchedVisitors = stats.paired_days > 0 ? stats.paired_visitors : 0;
  return {
    overall: visitRate(visitors, stats.views),
    matched: stats.paired_days > 0 ? visitRate(matchedVisitors, stats.paired_views) : '—',
    excluded: visitors - matchedVisitors,
  };
}
