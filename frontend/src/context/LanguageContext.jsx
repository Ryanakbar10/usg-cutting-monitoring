import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const LanguageContext = createContext({
  lang: 'id',
  isEn: false,
  setLang: () => {},
  L: (idText) => idText,
});

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatDateLang(isoDate, lang = 'id') {
  if (!isoDate) return '-';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts.map(Number);
  if (!y || !m || !d) return isoDate;
  if (lang === 'en') {
    return `${MONTHS_EN[m - 1] || ''} ${d}, ${y}`;
  }
  return `${d} ${MONTHS_ID[m - 1] || ''} ${y}`;
}

export function formatMonthLang(monthISO, lang = 'id') {
  const [y, m] = String(monthISO || '').split('-').map(Number);
  if (!y || !m) return monthISO || '-';
  const names = lang === 'en' ? MONTHS_EN : MONTHS_ID;
  return `${names[m - 1] || ''} ${y}`;
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem('usg_lang');
      return saved === 'en' ? 'en' : 'id';
    } catch {
      return 'id';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('usg_lang', lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const setLang = useCallback((next) => {
    setLangState(next === 'en' ? 'en' : 'id');
  }, []);

  const L = useCallback(
    (idText, enText) => (lang === 'en' ? enText : idText),
    [lang]
  );

  const value = useMemo(
    () => ({
      lang,
      isEn: lang === 'en',
      setLang,
      L,
    }),
    [lang, setLang, L]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
