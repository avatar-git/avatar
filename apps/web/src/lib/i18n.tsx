"use client";

/**
 * Internationalization — Multi-language + RTL Support
 *
 * Supported languages:
 *   - English (en) — LTR, default
 *   - Arabic (ar) — RTL
 *   - Spanish (es) — LTR
 *   - French (fr) — LTR
 *   - German (de) — LTR
 *   - Chinese Simplified (zh) — LTR
 *   - Japanese (ja) — LTR
 *   - Korean (ko) — LTR
 *   - Hindi (hi) — LTR
 *   - Portuguese (pt) — LTR
 *   - Turkish (tr) — LTR
 *   - Russian (ru) — LTR
 *
 * RTL languages: Arabic, Hebrew, Urdu, Persian
 * When RTL is active, layout mirrors automatically via CSS `dir="rtl"`
 */

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type Locale = "en" | "ar" | "es" | "fr" | "de" | "zh" | "ja" | "ko" | "hi" | "pt" | "tr" | "ru";

export const RTL_LOCALES: Locale[] = ["ar"];

export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  ar: "العربية",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  zh: "中文",
  ja: "日本語",
  ko: "한국어",
  hi: "हिन्दी",
  pt: "Português",
  tr: "Türkçe",
  ru: "Русский",
};

// Translation keys used across the app
type TranslationKeys = {
  // Capture screen
  "capture.title": string;
  "capture.quick": string;
  "capture.standard": string;
  "capture.ultra": string;
  "capture.quickDesc": string;
  "capture.standardDesc": string;
  "capture.ultraDesc": string;
  "capture.uploadOrTake": string;
  "capture.dragDrop": string;
  "capture.front": string;
  "capture.left": string;
  "capture.right": string;
  "capture.rotateHead": string;
  "capture.framesCaptures": string;
  "capture.confidence": string;
  "capture.processing": string;
  "capture.enhanceToUltra": string;
  "capture.noFaceDetected": string;
  "capture.detectionError": string;
  "capture.detectorNotReady": string;
  "capture.video": string;
  "capture.videoDesc": string;
  "capture.live": string;
  "capture.liveDesc": string;
  "capture.text": string;
  "capture.textDesc": string;
  // Editor
  "editor.body": string;
  "editor.hair": string;
  "editor.face": string;
  "editor.outfit": string;
  "editor.eyes": string;
  "editor.shoes": string;
  "editor.animation": string;
  "editor.export": string;
  "editor.skinTone": string;
  "editor.hairColor": string;
  "editor.eyeColor": string;
  "editor.headScale": string;
  "editor.chestWidth": string;
  "editor.armLength": string;
  "editor.resetAll": string;
  "editor.gaussianOn": string;
  "editor.gaussianOff": string;
  "editor.dragToRotate": string;
  "editor.likeness": string;
  // Catalog
  "catalog.all": string;
  "catalog.search": string;
  "catalog.noResults": string;
  // Export
  "export.title": string;
  "export.format": string;
  "export.quality": string;
  "export.include": string;
  "export.platform": string;
  "export.download": string;
  "export.copyUrl": string;
  "export.blendshapes": string;
  "export.skeleton": string;
  "export.animation": string;
  "export.gaussian": string;
  "export.draco": string;
  // Landing
  "landing.headline": string;
  "landing.subline": string;
  "landing.ctaQuick": string;
  "landing.ctaUltra": string;
  "landing.ctaDocs": string;
  "landing.trustLine": string;
  "landing.featuresTitle": string;
  "landing.howItWorksTitle": string;
  "landing.pricingTitle": string;
  "landing.faqTitle": string;
  "landing.devTitle": string;
  // Common
  "common.reset": string;
  "common.apply": string;
  "common.cancel": string;
  "common.close": string;
  "common.back": string;
  "common.next": string;
  "common.loading": string;
  "common.error": string;
  "common.success": string;
};

const translations: Record<Locale, TranslationKeys> = {
  en: {
    "capture.title": "Create Your Avatar",
    "capture.quick": "Quick",
    "capture.standard": "Standard",
    "capture.ultra": "Ultra 360°",
    "capture.quickDesc": "1 photo · Instant · Basic quality",
    "capture.standardDesc": "3 photos · Better detail · Enhanced quality",
    "capture.ultraDesc": "360° scan · Best detail · Highest quality",
    "capture.uploadOrTake": "Take a Selfie or Upload Photo",
    "capture.dragDrop": "Drag & drop or click to browse",
    "capture.front": "Front",
    "capture.left": "Left Side",
    "capture.right": "Right Side",
    "capture.rotateHead": "Slowly rotate your head in a circle",
    "capture.framesCaptures": "frames captured",
    "capture.confidence": "Confidence",
    "capture.processing": "Creating your avatar...",
    "capture.enhanceToUltra": "Enhance to Ultra Quality",
    "capture.noFaceDetected": "No face detected. Please use a clear photo with your face visible.",
    "capture.detectionError": "Face detection encountered an error. Please try another photo.",
    "capture.detectorNotReady": "Face detector is not ready. Please wait and try again.",
    "capture.video": "Video",
    "capture.videoDesc": "Record a short video for multi-view capture",
    "capture.live": "Live",
    "capture.liveDesc": "Real-time face tracking and expression mirror",
    "capture.text": "Text",
    "capture.textDesc": "Describe your avatar in words",
    "editor.body": "Body",
    "editor.hair": "Hair",
    "editor.face": "Face",
    "editor.outfit": "Outfit",
    "editor.eyes": "Eyes",
    "editor.shoes": "Shoes",
    "editor.animation": "Animation",
    "editor.export": "Export",
    "editor.skinTone": "Skin Tone",
    "editor.hairColor": "Hair Color",
    "editor.eyeColor": "Eye Color",
    "editor.headScale": "Head Scale",
    "editor.chestWidth": "Chest Width",
    "editor.armLength": "Arm Length",
    "editor.resetAll": "Reset All",
    "editor.gaussianOn": "Gaussian Splatting: ON (Experimental)",
    "editor.gaussianOff": "Gaussian Splatting: OFF (Experimental)",
    "editor.dragToRotate": "Drag to rotate • Scroll to zoom",
    "editor.likeness": "Likeness",
    "catalog.all": "All",
    "catalog.search": "Search assets...",
    "catalog.noResults": "No assets found",
    "export.title": "Export Your Avatar",
    "export.format": "Format",
    "export.quality": "Quality",
    "export.include": "Include",
    "export.platform": "Platform",
    "export.download": "Download",
    "export.copyUrl": "Copy HTTP URL",
    "export.blendshapes": "ARKit 52 Weights",
    "export.skeleton": "Skeleton (not included)",
    "export.animation": "Idle Animation",
    "export.gaussian": "Gaussian Splat Data",
    "export.draco": "Draco Compression",
    "landing.headline": "The Future of Digital Identity",
    "landing.subline": "Create 3D avatars from a single selfie. Browser-native. Privacy-first. Browser-native 3D avatar creation.",
    "landing.ctaQuick": "Create Your Avatar",
    "landing.ctaUltra": "Try 360° Scan — Ultra",
    "landing.ctaDocs": "Developer Docs",
    "landing.trustLine": "Free forever · No sign-up required · Your data never leaves your browser",
    "landing.featuresTitle": "Built for creators and developers",
    "landing.howItWorksTitle": "Three steps to your digital twin",
    "landing.pricingTitle": "Simple, transparent pricing",
    "landing.faqTitle": "Frequently asked questions",
    "landing.devTitle": "Built for developers",
    "common.reset": "Reset",
    "common.apply": "Apply",
    "common.cancel": "Cancel",
    "common.close": "Close",
    "common.back": "Back",
    "common.next": "Next",
    "common.loading": "Loading...",
    "common.error": "Something went wrong",
    "common.success": "Success!",
  },
  ar: {
    "capture.title": "أنشئ صورتك الرمزية",
    "capture.quick": "سريع",
    "capture.standard": "قياسي",
    "capture.ultra": "فائق 360°",
    "capture.quickDesc": "صورة واحدة · فوري · جودة أساسية",
    "capture.standardDesc": "٣ صور · تفاصيل أفضل · جودة محسّنة",
    "capture.ultraDesc": "مسح ٣٦٠° · أفضل تفاصيل · أعلى جودة",
    "capture.uploadOrTake": "التقط سيلفي أو ارفع صورة",
    "capture.dragDrop": "اسحب وأفلت أو انقر للتصفح",
    "capture.front": "أمامي",
    "capture.left": "الجانب الأيسر",
    "capture.right": "الجانب الأيمن",
    "capture.rotateHead": "أدر رأسك ببطء في دائرة",
    "capture.framesCaptures": "إطارات ملتقطة",
    "capture.confidence": "الثقة",
    "capture.processing": "جاري إنشاء صورتك الرمزية...",
    "capture.enhanceToUltra": "تحسين إلى جودة فائقة",
    "capture.noFaceDetected": "لم يتم اكتشاف وجه. يرجى استخدام صورة واضحة يظهر فيها وجهك.",
    "capture.detectionError": "واجه اكتشاف الوجه خطأ. يرجى تجربة صورة أخرى.",
    "capture.detectorNotReady": "كاشف الوجه غير جاهز. يرجى الانتظار والمحاولة مرة أخرى.",
    "capture.video": "فيديو",
    "capture.videoDesc": "سجل فيديو قصير للالتقاط متعدد الزوايا",
    "capture.live": "مباشر",
    "capture.liveDesc": "تتبع الوجه في الوقت الحقيقي ومرآة التعبيرات",
    "capture.text": "نص",
    "capture.textDesc": "صف شكل الأفاتار بالكلمات",
    "editor.body": "الجسم",
    "editor.hair": "الشعر",
    "editor.face": "الوجه",
    "editor.outfit": "الملابس",
    "editor.eyes": "العيون",
    "editor.shoes": "الأحذية",
    "editor.animation": "الحركة",
    "editor.export": "تصدير",
    "editor.skinTone": "لون البشرة",
    "editor.hairColor": "لون الشعر",
    "editor.eyeColor": "لون العيون",
    "editor.headScale": "حجم الرأس",
    "editor.chestWidth": "عرض الصدر",
    "editor.armLength": "طول الذراعين",
    "editor.resetAll": "إعادة تعيين الكل",
    "editor.gaussianOn": "الرش الغاوسي: مفعّل (تجريبي)",
    "editor.gaussianOff": "الرش الغاوسي: معطّل (تجريبي)",
    "editor.dragToRotate": "اسحب للتدوير • مرر للتكبير",
    "editor.likeness": "التشابه",
    "catalog.all": "الكل",
    "catalog.search": "بحث عن الأصول...",
    "catalog.noResults": "لم يتم العثور على أصول",
    "export.title": "تصدير صورتك الرمزية",
    "export.format": "الصيغة",
    "export.quality": "الجودة",
    "export.include": "تضمين",
    "export.platform": "المنصة",
    "export.download": "تحميل",
    "export.copyUrl": "نسخ رابط HTTP",
    "export.blendshapes": "أوزان ARKit ٥٢",
    "export.skeleton": "الهيكل العظمي (غير متوفر)",
    "export.animation": "حركة الخمول",
    "export.gaussian": "بيانات الرش الغاوسي",
    "export.draco": "ضغط دراكو",
    "landing.headline": "مستقبل الهوية الرقمية",
    "landing.subline": "أنشئ صورًا رمزية ثلاثية الأبعاد من سيلفي واحدة. يعمل في المتصفح. خصوصية أولاً. إنشاء صور رمزية ثلاثية الأبعاد في المتصفح.",
    "landing.ctaQuick": "أنشئ صورتك الرمزية",
    "landing.ctaUltra": "جرب المسح ٣٦٠° — فائق",
    "landing.ctaDocs": "وثائق المطورين",
    "landing.trustLine": "مجاني للأبد · لا تسجيل مطلوب · بياناتك لا تغادر متصفحك",
    "landing.featuresTitle": "مصمم للمبدعين والمطورين",
    "landing.howItWorksTitle": "ثلاث خطوات لتوأمك الرقمي",
    "landing.pricingTitle": "أسعار بسيطة وشفافة",
    "landing.faqTitle": "الأسئلة الشائعة",
    "landing.devTitle": "مصمم للمطورين",
    "common.reset": "إعادة تعيين",
    "common.apply": "تطبيق",
    "common.cancel": "إلغاء",
    "common.close": "إغلاق",
    "common.back": "رجوع",
    "common.next": "التالي",
    "common.loading": "جاري التحميل...",
    "common.error": "حدث خطأ ما",
    "common.success": "تم بنجاح!",
  },
  // Stubs for other languages — same keys, English values as placeholder
  es: {} as TranslationKeys,
  fr: {} as TranslationKeys,
  de: {} as TranslationKeys,
  zh: {} as TranslationKeys,
  ja: {} as TranslationKeys,
  ko: {} as TranslationKeys,
  hi: {} as TranslationKeys,
  pt: {} as TranslationKeys,
  tr: {} as TranslationKeys,
  ru: {} as TranslationKeys,
};

// Fill stubs with English fallbacks
for (const locale of Object.keys(translations) as Locale[]) {
  if (locale === "en" || locale === "ar") continue;
  translations[locale] = { ...translations.en };
}

// --- Context ---

interface I18nContextType {
  locale: Locale;
  dir: "ltr" | "rtl";
  t: (key: keyof TranslationKeys) => string;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18nContextType>({
  locale: "en",
  dir: "ltr",
  t: (key) => key,
  setLocale: () => {},
});

export function I18nProvider({ children, defaultLocale = "en" }: { children: ReactNode; defaultLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('morphaze-locale') as Locale | null;
      if (stored && Object.keys(LOCALE_NAMES).includes(stored)) return stored;
    }
    return defaultLocale;
  });

  const dir = RTL_LOCALES.includes(locale) ? "rtl" : "ltr";

  const t = useCallback(
    (key: keyof TranslationKeys): string => {
      return translations[locale]?.[key] ?? translations.en[key] ?? key;
    },
    [locale]
  );

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
    document.documentElement.dir = RTL_LOCALES.includes(newLocale) ? "rtl" : "ltr";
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
