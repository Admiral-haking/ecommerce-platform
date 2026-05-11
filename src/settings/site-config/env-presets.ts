export type EnvRequirementCategory = 'core' | 'database' | 'auth' | 'payments' | 'notifications' | 'ai';

export interface EnvRequirement {
  key: string;
  label: string;
  description: string;
  category: EnvRequirementCategory;
  secret?: boolean;
  optional?: boolean;
  docUrl?: string;
  example?: string;
}

export const ENV_REQUIREMENTS: EnvRequirement[] = [
  {
    key: 'NODE_ENV',
    label: 'NODE_ENV',
    description: 'نوع محیط اجرای برنامه (development / production) را مشخص می‌کند.',
    category: 'core',
    secret: false,
    example: 'production',
  },
  {
    key: 'MONGO_URI',
    label: 'MONGO_URI',
    description: 'رشته اتصال کامل پایگاه داده MongoDB شامل کاربر، رمز و نام دیتابیس.',
    category: 'database',
    secret: true,
    example: 'mongodb://user:pass@host:27017/app?authSource=admin',
  },
  {
    key: 'APP_BASE_URL',
    label: 'APP_BASE_URL',
    description: 'آدرس کامل دامنه برنامه برای ساخت لینک‌ها و کال‌بک پرداخت.',
    category: 'core',
    secret: false,
    example: 'https://example.com/',
  },
  {
    key: 'JWT_SECRET',
    label: 'JWT_SECRET',
    description: 'کلید امضای توکن‌های ورود پنل مدیریت.',
    category: 'auth',
    secret: true,
  },
  {
    key: 'JWT_TTL_SECONDS',
    label: 'JWT_TTL_SECONDS',
    description: 'مدت اعتبار توکن ورود (بر حسب ثانیه).',
    category: 'auth',
    secret: false,
    example: '3600',
  },
  {
    key: 'PAYMENT_CALLBACK_PATH',
    label: 'PAYMENT_CALLBACK_PATH',
    description: 'مسیر بازگشت درگاه پرداخت که تراکنش را تایید می‌کند.',
    category: 'payments',
    secret: false,
    example: '/payments/verify',
  },
  {
    key: 'ZARINPAL_MERCHANT_ID',
    label: 'ZARINPAL_MERCHANT_ID',
    description: 'شناسه پذیرنده زرین‌پال برای درخواست تراکنش.',
    category: 'payments',
    secret: true,
  },
  {
    key: 'ZARINPAL_SANDBOX',
    label: 'ZARINPAL_SANDBOX',
    description: 'فعال/غیرفعال بودن حالت تست زرین‌پال (true/false).',
    category: 'payments',
    secret: false,
    optional: true,
    example: 'true',
  },
  {
    key: 'GHASEDAK_API_KEY',
    label: 'GHASEDAK_API_KEY',
    description: 'کلید دسترسی Ghasedak برای ارسال پیامک.',
    category: 'notifications',
    secret: true,
    docUrl: 'https://ghasedak.me/docs#VerificationOldBox',
  },
  {
    key: 'OPENAI_API_KEY',
    label: 'OPENAI_API_KEY',
    description: 'کلید OpenAI برای ابزارهای تولید محتوا.',
    category: 'ai',
    secret: true,
    optional: true,
  },
  {
    key: 'LLM_API_KEY',
    label: 'LLM_API_KEY',
    description: 'کلید مدل زبان داخلی برای تکمیل فرم‌ها.',
    category: 'ai',
    secret: true,
    optional: true,
  },
];
