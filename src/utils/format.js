// Small shared formatting helpers (Indian grouping for money).

export function money(n, dp = 2) {
  const v = Number(n) || 0;
  const str = Math.abs(v).toLocaleString('en-IN', {
    minimumFractionDigits: dp,
    maximumFractionDigits: dp
  });
  return (v < 0 ? '-' : '') + '\u20B9' + str;
}

export function timeHM(t) {
  return new Date(t).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export function dateDM(t) {
  return new Date(t).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short'
  });
}

export function signed(n, dp = 2) {
  const v = Number(n) || 0;
  const str = Math.abs(v).toFixed(dp);
  return (v >= 0 ? '+' : '-') + '\u20B9' + str;
}
