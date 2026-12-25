const PERIODS = {
  hourly: { factor: 2080, label: 'hourly', assumption: '40 paid hours per week × 52 weeks' },
  daily: { factor: 260, label: 'daily', assumption: '5 paid days per week × 52 weeks' },
  weekly: { factor: 52, label: 'weekly', assumption: '52 paid weeks per year' },
  monthly: { factor: 12, label: 'monthly', assumption: '12 paid months per year' },
  yearly: { factor: 1, label: 'yearly', assumption: 'No period conversion' },
  annual: { factor: 1, label: 'annual', assumption: 'No period conversion' },
  annually: { factor: 1, label: 'annual', assumption: 'No period conversion' },
};

function parseAmount(value) {
  if (typeof value !== 'string' || !/^\d[\d,]*(?:\.\d+)?$/.test(value.trim())) return null;
  const amount = Number(value.replace(/,/g, ''));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function formatAmount(value) {
  return new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(value);
}

export function analyzeJobSalary(salary = '') {
  const original = String(salary || '').trim();
  const match = original.match(/^([A-Z]{3})\s+(\d[\d,]*(?:\.\d+)?)(?:\s*[–-]\s*(\d[\d,]*(?:\.\d+)?))?\s+([a-z]+)$/i);
  if (!match) {
    return { status: original ? 'unparseable' : 'not-provided', original, annualized: null, explanation: original ? 'The advertised salary format or currency is not clear enough to calculate an annual equivalent.' : 'The employer or source did not provide salary information.' };
  }
  const currency = match[1].toUpperCase();
  const min = parseAmount(match[2]);
  const max = match[3] ? parseAmount(match[3]) : min;
  const periodKey = match[4].toLowerCase();
  const period = PERIODS[periodKey];
  if (!min || !max || !period || max < min) {
    return { status: 'unparseable', original, annualized: null, explanation: 'The salary amount, range or pay period is invalid or unsupported; no estimate is shown.' };
  }
  const annualMin = min * period.factor;
  const annualMax = max * period.factor;
  return {
    status: 'estimated',
    original,
    currency,
    period: period.label,
    annualized: {
      min: annualMin,
      max: annualMax,
      label: annualMin === annualMax
        ? `${currency} ${formatAmount(annualMin)} / year estimated`
        : `${currency} ${formatAmount(annualMin)}–${formatAmount(annualMax)} / year estimated`,
    },
    explanation: `Estimated using ${period.assumption}. This is not a guaranteed total compensation figure. Currency conversion, tax, bonuses, unpaid leave and employer-specific hours are not included.`,
  };
}
