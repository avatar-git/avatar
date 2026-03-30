/**
 * Internationalization Provider for editor-web.
 *
 * Lightweight wrapper that mirrors the full I18nProvider from apps/web/src/lib/i18n.tsx
 * but is self-contained within the editor-web package.
 *
 * Supports locale detection from localStorage and RTL for Arabic.
 */

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

export type Locale = 'en' | 'ar' | 'es' | 'fr' | 'de' | 'zh' | 'ja' | 'ko';

const RTL_LOCALES: Locale[] = ['ar'];

const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  ar: 'العربية',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  zh: '中文',
  ja: '日本語',
  ko: '한국어',
};

// Editor-specific translation keys
type EditorTranslationKeys = {
  'editor.face': string;
  'editor.body': string;
  'editor.hair': string;
  'editor.clothing': string;
  'editor.shoes': string;
  'editor.glasses': string;
  'editor.animation': string;
  'editor.scene': string;
  'editor.export': string;
  'editor.save': string;
  'editor.noAvatar': string;
  'common.reset': string;
  'common.apply': string;
  'common.cancel': string;
  'common.close': string;
  'common.loading': string;
};

const translations: Record<Locale, EditorTranslationKeys> = {
  en: {
    'editor.face': 'Face',
    'editor.body': 'Body',
    'editor.hair': 'Hair',
    'editor.clothing': 'Clothes',
    'editor.shoes': 'Shoes',
    'editor.glasses': 'Glasses',
    'editor.animation': 'Anim',
    'editor.scene': 'Scene',
    'editor.export': 'Export',
    'editor.save': 'Save',
    'editor.noAvatar': 'No avatar loaded',
    'common.reset': 'Reset',
    'common.apply': 'Apply',
    'common.cancel': 'Cancel',
    'common.close': 'Close',
    'common.loading': 'Loading...',
  },
  ar: {
    'editor.face': 'الوجه',
    'editor.body': 'الجسم',
    'editor.hair': 'الشعر',
    'editor.clothing': 'الملابس',
    'editor.shoes': 'الأحذية',
    'editor.glasses': 'النظارات',
    'editor.animation': 'الحركة',
    'editor.scene': 'المشهد',
    'editor.export': 'تصدير',
    'editor.save': 'حفظ',
    'editor.noAvatar': 'لا توجد صورة رمزية محملة',
    'common.reset': 'إعادة تعيين',
    'common.apply': 'تطبيق',
    'common.cancel': 'إلغاء',
    'common.close': 'إغلاق',
    'common.loading': 'جاري التحميل...',
  },
  // Stubs filled with English fallbacks below
  es: {} as EditorTranslationKeys,
  fr: {} as EditorTranslationKeys,
  de: {} as EditorTranslationKeys,
  zh: {} as EditorTranslationKeys,
  ja: {} as EditorTranslationKeys,
  ko: {} as EditorTranslationKeys,
};

// Fill stubs with English fallbacks
for (const locale of Object.keys(translations) as Locale[]) {
  if (locale === 'en' || locale === 'ar') continue;
  translations[locale] = { ...translations.en };
}

interface I18nContextType {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  t: (key: keyof EditorTranslationKeys) => string;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18nContextType>({
  locale: 'en',
  dir: 'ltr',
  t: (key) => key,
  setLocale: () => {},
});

export function I18nProvider({ children, defaultLocale = 'en' }: { children: ReactNode; defaultLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('morphaze-locale') as Locale | null;
      if (stored && Object.keys(LOCALE_NAMES).includes(stored)) return stored;
    }
    return defaultLocale;
  });

  const dir = RTL_LOCALES.includes(locale) ? 'rtl' : 'ltr';

  const t = useCallback(
    (key: keyof EditorTranslationKeys): string => {
      return translations[locale]?.[key] ?? translations.en[key] ?? key;
    },
    [locale],
  );

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    document.documentElement.dir = RTL_LOCALES.includes(newLocale) ? 'rtl' : 'ltr';
    document.documentElement.lang = newLocale;
    if (typeof window !== 'undefined') {
      localStorage.setItem('morphaze-locale', newLocale);
    }
  }, []);

  return (
    <I18nContext.Provider value={{ locale, dir, t, setLocale }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}

export function useTranslation() {
  const { t } = useContext(I18nContext);
  return t;
}
