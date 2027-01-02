export function formatNumberID(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: num % 1 === 0 ? 0 : 1,
  }).format(num);
}

export function formatPercentID(value, withSign = false) {
  const num = Number(value || 0);
  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(num));

  if (withSign) {
    const sign = num >= 0 ? '+' : '-';
    return `${sign}${formatted}%`;
  }
  return `${formatted}%`;
}

export function formatDateID(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function downloadSectionTemplate(section) {
  const { downloadStyledSectionTemplate } = await import('./generateStyledExcel');
  return downloadStyledSectionTemplate(section);
}
