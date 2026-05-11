import { z } from 'zod';

function optionalString() {
  return z
    .string()
    .trim()
    .optional()
    .transform((value) => value ?? '');
}

function optionalUrl(message: string) {
  return z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^https?:\/\/.+/i.test(value), { message })
    .transform((value) => value ?? '');
}

function numericString(message: string) {
  return z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || /^\d+$/.test(value), { message })
    .transform((value) => (value && value.length > 0 ? value : '5'));
}

export const configFieldsSchema = z.object({
  smsSignature: optionalString(),
  marketingWhatsAppLink: optionalUrl('لینک واتساپ معتبر نیست'),
  lowStockThreshold: numericString('فقط عدد وارد کنید'),
  maintenanceMode: z.boolean(),
});

export type ConfigFieldValues = z.infer<typeof configFieldsSchema>;
export type ConfigFieldKey = keyof ConfigFieldValues;

export const CONFIG_FIELD_DEFAULTS: ConfigFieldValues = {
  smsSignature: '',
  marketingWhatsAppLink: '',
  lowStockThreshold: '5',
  maintenanceMode: false,
};

export const REQUIRED_CONFIG_FIELD_KEYS: ConfigFieldKey[] = [];

export type ConfigFieldInputType = 'text' | 'textarea' | 'url' | 'switch' | 'tel';

export interface ConfigFieldDefinition {
  key: ConfigFieldKey;
  label: string;
  helperText?: string;
  placeholder?: string;
  type?: ConfigFieldInputType;
  envKey?: string;
  required?: boolean;
  rows?: number;
}

export interface ConfigSectionDefinition {
  id: string;
  title: string;
  subtitle: string;
  fields: ConfigFieldDefinition[];
}

export const CONFIG_SECTIONS: ConfigSectionDefinition[] = [
  {
    id: 'notifications',
    title: 'پیامک و مارکتینگ',
    subtitle: 'اطلاعاتی که به پیامک‌ها و کانال‌های ارتباطی اضافه می‌شود.',
    fields: [
      {
        key: 'smsSignature',
        label: 'امضای انتهای پیامک',
        helperText: 'در انتهای تمام پیامک‌ها اضافه می‌شود.',
        placeholder: 'فروشگاه قلب دوم',
      },
      {
        key: 'marketingWhatsAppLink',
        label: 'لینک واتساپ فروش',
        helperText: 'در صفحه تماس و پیامک‌های پیگیری استفاده خواهد شد.',
        placeholder: 'https://wa.me/98xxxxxxxxxx',
        type: 'url',
      },
      {
        key: 'lowStockThreshold',
        label: 'آستانه هشدار اتمام موجودی',
        helperText: 'وقتی موجودی محصول به این عدد برسد هشدار ارسال می‌شود.',
        placeholder: '5',
      },
    ],
  },
  {
    id: 'ops',
    title: 'عملیات و نگهداشت',
    subtitle: 'حالت تعمیر و نگهداشت سراسری فروشگاه.',
    fields: [
      {
        key: 'maintenanceMode',
        label: 'حالت تعمیرات',
        helperText: 'در حال حاضر فقط برای اطلاع داخلی استفاده می‌شود.',
        type: 'switch',
      },
    ],
  },
];
