'use strict';

const referencePackages = [
  {
    id: 'business-wordpress', category: 'website:business:wordpress', provider: 'ایران‌طراح',
    title: 'سایت وردپرسی شرکتی', scope: 'معرفی شرکت، خدمات، نمونه‌کار و دریافت درخواست',
    url: 'https://irantarah.com/services/web-design/pricing/',
    kind: 'range', amount: 25e6, max: 40e6
  },
  {
    id: 'business-custom', category: 'website:business:custom', provider: 'ایران‌طراح',
    title: 'سایت شرکتی اختصاصی', scope: 'طراحی و پنل متناسب با فرایندهای شرکت',
    url: 'https://irantarah.com/services/web-design/pricing/',
    kind: 'range', amount: 35e6, max: 60e6
  },
  {
    id: 'store-wordpress', category: 'website:store:wordpress', provider: 'ایران‌طراح',
    title: 'فروشگاه وردپرسی', scope: 'فروش آنلاین با امکانات متعارف فروشگاهی',
    url: 'https://irantarah.com/services/web-design/pricing/',
    kind: 'range', amount: 40e6, max: 60e6
  },
  {
    id: 'store-custom', category: 'website:store:custom', provider: 'ایران‌طراح',
    title: 'فروشگاه اختصاصی', scope: 'مدیریت محصول و سفارش با امکانات و فرایندهای سفارشی',
    url: 'https://irantarah.com/services/web-design/pricing/',
    kind: 'range', amount: 50e6, max: 90e6
  },
  {
    id: 'automation', category: 'automation', provider: 'یازیاپ',
    title: 'اتوماسیون فرایندها', scope: 'اجرای اتوماسیون، مانند گزارش‌گیری، انتقال داده و اعلان',
    url: 'https://yazyap.ir/services/automation',
    kind: 'starting', amount: 15e6
  },
  {
    id: 'chatbot-ready', category: 'chatbot:ready', provider: 'یازیاپ',
    title: 'پلن شروع دستیار سایت', scope: 'تا ۵۰۰ گفت‌وگو در ماه برای هر سایت، با میزبانی و پشتیبانی',
    url: 'https://yazyap.ir/products/ai-assistant',
    kind: 'monthly', amount: 890000
  },
  {
    id: 'chatbot-custom', category: 'chatbot:custom', provider: 'DGSM',
    title: 'چت‌بات سایت', scope: 'پاسخ از اطلاعات کسب‌وکار، ثبت درخواست، نصب و یک سال پشتیبانی',
    url: 'https://dgsm.ir/automation/pricing/',
    kind: 'starting', amount: 20e6
  },
  {
    id: 'agent', category: 'agent', provider: 'آروین شاه‌پسند',
    title: 'پایهٔ ایجنت هوش مصنوعی', scope: 'راه‌اندازی، پرامپت سیستمی، اتصال مدل و آزمایش',
    url: 'https://arvinzax.ir/gheymat-ai-agent',
    kind: 'starting', amount: 22e6
  },
  {
    id: 'custom', category: 'custom', provider: 'نیاسا',
    title: 'بستهٔ ابزار داخلی', scope: 'یک فرایند، دسترسی کاربران، گزارش، استقرار و دو ماه پشتیبانی',
    url: 'https://niasa.io/pricing/custom-software',
    kind: 'starting', amount: 90e6
  }
];

const referenceSeedDate = '2026-12-28';
if (typeof module !== 'undefined') module.exports = { referencePackages, referenceSeedDate };
