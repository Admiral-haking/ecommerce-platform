'use client';

import { JSX, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  CircularProgress,
  Container,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import { Form, Field } from '@/components/hook-form';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import type { Control } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { useRouter, useSearchParams } from 'next/navigation';
import type { AttributeKind, ColorFamily } from '@/catalog/models/ProductType';
import AIProductTypeChatDialog from './components/llm-text';

const ATTRIBUTE_KIND_VALUES = ['text', 'number', 'boolean', 'enum', 'multi-enum', 'json', 'color'] as const satisfies AttributeKind[];

const ATTRIBUTE_KIND_LABEL: Record<AttributeKind, string> = {
  text: 'متن',
  number: 'عدد',
  boolean: 'بلی/خیر',
  enum: 'لیست انتخابی',
  'multi-enum': 'لیست چندانتخابی',
  json: 'JSON',
  color: 'رنگ',
};

const COLOR_FAMILY_OPTIONS: Array<{ value: ColorFamily | ''; label: string }> = [
  { value: '', label: 'نامشخص' },
  { value: 'red', label: 'قرمز' },
  { value: 'orange', label: 'نارنجی' },
  { value: 'yellow', label: 'زرد' },
  { value: 'green', label: 'سبز' },
  { value: 'blue', label: 'آبی' },
  { value: 'purple', label: 'بنفش' },
  { value: 'brown', label: 'قهوه‌ای' },
  { value: 'black', label: 'مشکی' },
  { value: 'white', label: 'سفید' },
  { value: 'grey', label: 'طوسی' },
  { value: 'multi', label: 'چند رنگ' },
];

const ATTRIBUTE_KIND_SET = new Set<AttributeKind>(ATTRIBUTE_KIND_VALUES);
const COLOR_FAMILY_VALUES: ColorFamily[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'brown',
  'black',
  'white',
  'grey',
  'multi',
];
const COLOR_FAMILY_SET = new Set<ColorFamily>(COLOR_FAMILY_VALUES);

type AttributeFormValue = {
  key: string;
  label: string;
  kind: AttributeKind;
  required: boolean;
  variant: boolean;
  filterable: boolean;
  searchable: boolean;
  enumValuesText: string;
  min: string;
  max: string;
  regex: string;
  unit: string;
  colorValues: ColorValueFormValue[];
};

type ColorSwatchFormValue = {
  value: string;
};

type ColorValueFormValue = {
  key: string;
  name: string;
  swatches: ColorSwatchFormValue[];
  family: ColorFamily | '';
  rtlName: string;
  aliases: string;
  active: boolean;
};

type ProductTypeFormValues = {
  name: string;
  version: string;
  attributes: AttributeFormValue[];
};

type ProductTypeDTO = {
  _id?: string;
  name?: string;
  version?: number;
  attributes?: Array<{
    key: string;
    label: string;
    kind: AttributeKind;
    required?: boolean;
    variant?: boolean;
    filterable?: boolean;
    searchable?: boolean;
    enumValues?: string[];
    min?: number;
    max?: number;
    regex?: string;
    unit?: string;
    values?: Array<{
      key: string;
      name: string;
      swatches: string[];
      family?: ColorFamily;
      rtlName?: string;
      aliases?: string[];
      active?: boolean;
    }>;
  }>;
};

type ProductTypeApiResponse = {
  productType?: Record<string, unknown> | null;
};

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) {
    const message = (await response.text().catch(() => '')) || response.statusText;
    throw new Error(message || 'Failed to load product type');
  }
  return (await response.json()) as T;
}

function normalizeColorValueResponse(input: unknown): {
  key: string;
  name: string;
  swatches: string[];
  family?: ColorFamily;
  rtlName?: string;
  aliases?: string[];
  active?: boolean;
} | null {
  if (typeof input !== 'object' || input === null) {
    return null;
  }
  const value = input as Record<string, unknown>;
  const key = typeof value.key === 'string' ? value.key : '';
  const name = typeof value.name === 'string' ? value.name : '';
  const swatches = Array.isArray(value.swatches)
    ? (value.swatches as unknown[])
      .map((swatch) => String(swatch).trim())
      .filter((swatch) => swatch.length > 0)
    : [];
  if (!key || !name || swatches.length === 0) {
    return null;
  }
  const familyValue = typeof value.family === 'string' ? (value.family as ColorFamily) : undefined;
  const family = familyValue && COLOR_FAMILY_SET.has(familyValue) ? familyValue : undefined;
  const aliases = Array.isArray(value.aliases)
    ? (value.aliases as unknown[])
      .map((alias) => String(alias).trim())
      .filter((alias) => alias.length > 0)
    : undefined;
  return {
    key,
    name,
    swatches,
    family,
    rtlName: typeof value.rtlName === 'string' && value.rtlName.trim().length > 0 ? value.rtlName.trim() : undefined,
    aliases,
    active: value.active === undefined ? true : Boolean(value.active),
  };
}

function normalizeAttributeResponse(input: unknown): ProductTypeDTO['attributes'][] | null {
  if (typeof input !== 'object' || input === null) {
    return null;
  }
  const attribute = input as Record<string, unknown>;
  const key = typeof attribute.key === 'string' ? attribute.key : '';
  const label = typeof attribute.label === 'string' ? attribute.label : '';
  const rawKind = typeof attribute.kind === 'string' ? (attribute.kind as AttributeKind) : 'text';
  const kind = ATTRIBUTE_KIND_SET.has(rawKind) ? rawKind : 'text';
  if (!key || !label) {
    return null;
  }

  const enumValues = Array.isArray(attribute.enumValues)
    ? (attribute.enumValues as unknown[])
      .map((value) => String(value).trim())
      .filter((value) => value.length > 0)
    : undefined;

  const values = Array.isArray(attribute.values)
    ? (attribute.values as unknown[])
      .map(normalizeColorValueResponse)
      .filter((value): value is NonNullable<ReturnType<typeof normalizeColorValueResponse>> => value !== null)
    : undefined;

  return {
    key,
    label,
    kind,
    required: attribute.required === undefined ? undefined : Boolean(attribute.required),
    variant: attribute.variant === undefined ? undefined : Boolean(attribute.variant),
    filterable: attribute.filterable === undefined ? undefined : Boolean(attribute.filterable),
    searchable: attribute.searchable === undefined ? undefined : Boolean(attribute.searchable),
    enumValues,
    min: typeof attribute.min === 'number' ? attribute.min : undefined,
    max: typeof attribute.max === 'number' ? attribute.max : undefined,
    regex: typeof attribute.regex === 'string' ? attribute.regex : undefined,
    unit: typeof attribute.unit === 'string' ? attribute.unit : undefined,
    values,
  } as any;
}

function normalizeProductTypeResponse(input: Record<string, unknown> | null | undefined): ProductTypeDTO | null {
  if (!input) {
    return null;
  }

  const attributes: any[] = Array.isArray(input.attributes)
    ? (input.attributes as unknown[])
      .map(normalizeAttributeResponse)
      .filter((attribute): attribute is NonNullable<ReturnType<typeof normalizeAttributeResponse>> => attribute !== null)
    : [];

  return {
    _id: typeof input._id === 'string' ? input._id : typeof input.id === 'string' ? input.id : undefined,
    name: typeof input.name === 'string' ? input.name : undefined,
    version: typeof input.version === 'number' ? input.version : undefined,
    attributes,
  };
}

const colorSwatchSchema = z
  .object({
    value: z
      .string()
      .trim()
      .min(1, 'کد رنگ الزامی است')
      .regex(/^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/, 'کد رنگ باید در قالب هگز باشد'),
  })
  .superRefine((swatch, ctx) => {
    if (!swatch.value.startsWith('#')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'کد رنگ باید با # شروع شود',
        path: ['value'],
      });
    }
  });

const colorValueFormSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'شناسه رنگ الزامی است')
      .max(100, 'حداکثر ۱۰۰ کاراکتر')
      .regex(/^[a-z0-9-]+$/, 'شناسه فقط شامل حروف کوچک، اعداد و خط تیره باشد'),
    name: z.string().trim().min(1, 'نام رنگ الزامی است').max(200, 'حداکثر ۲۰۰ کاراکتر'),
    swatches: z
      .array(colorSwatchSchema)
      .min(1, 'حداقل یک کد رنگ لازم است')
      .max(6, 'حداکثر ۶ کد رنگ پشتیبانی می‌شود'),
    family: z
      .enum(['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'brown', 'black', 'white', 'grey', 'multi'])
      .optional()
      .or(z.literal('')),
    rtlName: z.string().trim().max(200).optional().default(''),
    aliases: z.string().trim().max(500).optional().default(''),
    active: z.boolean().optional().default(true),
  })
  .superRefine((color, ctx) => {
    const uniqueSwatches = new Set(color.swatches.map((swatch) => swatch.value.toLowerCase()));
    if (uniqueSwatches.size !== color.swatches.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'کدهای رنگ تکراری مجاز نیست',
        path: ['swatches'],
      });
    }
  });

const attributeSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1, 'شناسه ویژگی الزامی است')
      .max(100, 'شناسه ویژگی حداکثر باید ۱۰۰ کاراکتر باشد')
      .regex(/^[a-zA-Z0-9_]+$/, 'شناسه فقط باید شامل حروف انگلیسی، اعداد و آندرلاین باشد'),
    label: z
      .string()
      .trim()
      .min(1, 'برچسب ویژگی الزامی است')
      .max(200, 'برچسب ویژگی حداکثر باید ۲۰۰ کاراکتر باشد'),
    kind: z.enum(ATTRIBUTE_KIND_VALUES),
    required: z.boolean().optional(),
    variant: z.boolean().optional(),
    filterable: z.boolean().optional(),
    searchable: z.boolean().optional(),
    enumValuesText: z.string().optional(),
    min: z.string().optional(),
    max: z.string().optional(),
    regex: z.string().optional(),
    unit: z.string().optional(),
    colorValues: z.array(colorValueFormSchema).optional().default([]),
  })
  .superRefine((attr, ctx) => {
    const isEnum = attr.kind === 'enum' || attr.kind === 'multi-enum';
    const enumValues = (attr.enumValuesText ?? '').split('\n').map((v) => v.trim()).filter(Boolean);
    if (isEnum && enumValues.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'برای ویژگی‌های لیستی حداقل یک گزینه لازم است',
        path: ['enumValuesText'],
      });
    }

    const min = (attr.min ?? '').trim();
    const max = (attr.max ?? '').trim();

    if (min && Number.isNaN(Number(min))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'حداقل باید عددی باشد',
        path: ['min'],
      });
    }

    if (max && Number.isNaN(Number(max))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'حداکثر باید عددی باشد',
        path: ['max'],
      });
    }

    if (min && max && !Number.isNaN(Number(min)) && !Number.isNaN(Number(max)) && Number(min) > Number(max)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'حداقل نمی‌تواند از حداکثر بیشتر باشد',
        path: ['min'],
      });
    }

    if (attr.kind === 'color') {
      const colorValues = attr.colorValues ?? [];
      if (colorValues.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'حداقل یک رنگ باید تعریف شود',
          path: ['colorValues'],
        });
      }
      const seen = new Set<string>();
      colorValues.forEach((color, index) => {
        const key = color.key.trim().toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'شناسه رنگ تکراری است',
            path: ['colorValues', index, 'key'],
          });
        }
        seen.add(key);
      });
    }
  });

const productTypeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'نام نوع محصول الزامی است')
    .max(200, 'نام باید حداکثر ۲۰۰ کاراکتر باشد'),
  version: z
    .string()
    .optional()
    .superRefine((val, ctx) => {
      const raw = (val ?? '').trim();
      if (!raw) return;
      if (!/^\d+$/.test(raw)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'نسخه باید عدد صحیح مثبت باشد', path: [] });
      }
    }),
  attributes: z.array(attributeSchema),
});

function buildDefaultValues(productType?: ProductTypeDTO | null): ProductTypeFormValues {
  return {
    name: productType?.name ?? '',
    version: productType?.version != null ? String(productType.version) : '',
    attributes: (productType?.attributes ?? []).map((attr) => ({
      key: attr.key ?? '',
      label: attr.label ?? '',
      kind: attr.kind ?? 'text',
      required: Boolean(attr.required),
      variant: Boolean(attr.variant),
      filterable: Boolean(attr.filterable),
      searchable: Boolean(attr.searchable),
      enumValuesText: (attr.enumValues ?? []).join('\n'),
      min: attr.min != null ? String(attr.min) : '',
      max: attr.max != null ? String(attr.max) : '',
      regex: attr.regex ?? '',
      unit: attr.unit ?? '',
      colorValues:
        attr.kind === 'color'
          ? (attr.values ?? []).map((value) => ({
            key: value.key ?? '',
            name: value.name ?? '',
            swatches: (value.swatches ?? ['#FFFFFF']).map((swatch) => ({ value: swatch })),
            family: value.family ?? '',
            rtlName: value.rtlName ?? '',
            aliases: (value.aliases ?? []).join('\n'),
            active: value.active ?? true,
          }))
          : [],
    })),
  };
}

function createEmptyAttribute(): AttributeFormValue {
  return {
    key: '',
    label: '',
    kind: 'text',
    required: false,
    variant: false,
    filterable: false,
    searchable: false,
    enumValuesText: '',
    min: '',
    max: '',
    regex: '',
    unit: '',
    colorValues: [],
  };
}

function createEmptyColorValue(): ColorValueFormValue {
  return {
    key: '',
    name: '',
    swatches: [{ value: '#FFFFFF' }],
    family: '',
    rtlName: '',
    aliases: '',
    active: true,
  };
}

interface ProductTypeSaveFormProps {
  defaultValues?: ProductTypeDTO | null;
  productTypesData: any
}

type ColorValuesEditorProps = {
  control: Control<ProductTypeFormValues>;
  attributeIndex: number;
};

type ColorValueItemProps = {
  control: Control<ProductTypeFormValues>;
  attributeIndex: number;
  colorIndex: number;
  onRemove: () => void;
  canRemove: boolean;
};

function ProductTypeSaveForm({ defaultValues = null, productTypesData }: ProductTypeSaveFormProps): JSX.Element {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);

  const [llm, setLLM] = useState(false)

  const methods = useForm<ProductTypeFormValues>({
    resolver: zodResolver(productTypeSchema as any),
    defaultValues: buildDefaultValues(defaultValues ?? undefined),
  });

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = methods;

  const attributeValues = useWatch({ control, name: 'attributes' });
  const { fields, append, remove } = useFieldArray({ control, name: 'attributes' });

  useEffect(() => {
    reset(buildDefaultValues(defaultValues ?? undefined));
    setFormError(null);
  }, [defaultValues, reset]);

  const isUpdate = useMemo(() => Boolean(defaultValues?._id), [defaultValues?._id]);

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);

    const payload: Record<string, unknown> = {
      name: values.name.trim(),
    };

    const versionRaw = values.version.trim();
    if (versionRaw) {
      payload.version = Number(versionRaw);
    }

    payload.attributes = values.attributes.map((attr) => {
      const base: Record<string, unknown> = {
        key: attr.key?.trim(),
        label: attr.label?.trim(),
        kind: attr.kind,
      };

      if (attr.required) base.required = true;
      if (attr.variant) base.variant = true;
      if (attr.filterable) base.filterable = true;
      if (attr.searchable) base.searchable = true;

      if (attr.kind === 'enum' || attr.kind === 'multi-enum') {
        const enumValues = attr.enumValuesText
          .split('\n')
          .map((value) => value?.trim())
          .filter((value) => value.length > 0);
        if (enumValues.length > 0) {
          base.enumValues = enumValues;
        }
      }

      if (attr.kind === 'color') {
        base.values = attr.colorValues.map((color) => {
          const swatches = color.swatches
            .map((swatch) => swatch.value?.trim())
            .filter((swatch) => swatch.length > 0);
          const aliases = color.aliases
            .split('\n')
            .map((alias) => alias?.trim())
            .filter((alias) => alias.length > 0);
          return {
            key: color.key?.trim(),
            name: color.name?.trim(),
            swatches,
            family: color.family || undefined,
            rtlName: color.rtlName?.trim() || undefined,
            aliases: aliases.length > 0 ? aliases : undefined,
            active: color.active,
          };
        });
      }

      const minRaw = attr.min?.trim();
      const maxRaw = attr.max?.trim();
      if (minRaw) base.min = Number(minRaw);
      if (maxRaw) base.max = Number(maxRaw);

      if (attr.regex?.trim()) base.regex = attr.regex.trim();
      if (attr.unit?.trim()) base.unit = attr.unit.trim();

      return base;
    });

    try {
      const url = isUpdate ? `/api/catalog/product-types/${defaultValues!._id}` : '/api/catalog/product-types';
      const method = isUpdate ? 'PATCH' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let message = response.statusText || 'خطا در ذخیره نوع محصول';
        try {
          const data = (await response.json()) as { error?: string };
          if (data?.error) message = data.error;
        } catch {
          // swallow json parse errors
        }
        setFormError(message);
        toast.error(message);
        return;
      }

      toast.success(isUpdate ? 'نوع محصول با موفقیت به‌روزرسانی شد.' : 'نوع محصول جدید ایجاد شد.');
      router.push('/admin/catalog/product-types');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطایی رخ داد';
      setFormError(message);
      toast.error(message);
    }
  });

  return (
    <Container maxWidth="lg">
      <Form methods={methods as any} onSubmit={onSubmit}>
        <Stack spacing={3}>
          <Typography variant="h4">{isUpdate ? 'ویرایش نوع محصول' : 'ایجاد نوع محصول'}</Typography>

          {formError ? <Alert severity="error">{formError}</Alert> : null}

          <Card>
            <CardHeader title="اطلاعات پایه" />
            <CardContent>
              <Stack spacing={2}>
                <Field.Text name="name" label="نام نوع محصول *" />
                <Field.Text
                  name="version"
                  label="نسخه"

                  inputProps={{ inputMode: 'numeric', pattern: '\\d*', dir: 'ltr' }}
                  helperText="در صورت خالی بودن مقدار ۱ در نظر گرفته می‌شود"
                />
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="ویژگی‌ها"
              action={
                <Button variant="outlined" onClick={() => append(createEmptyAttribute())}>
                  افزودن ویژگی
                </Button>
              }
            />

            <CardContent>
              <Stack spacing={3}>
                {fields.length === 0 ? (
                  <Typography color="text.secondary">هنوز هیچ ویژگی‌ای اضافه نشده است.</Typography>
                ) : null}

                {fields.map((field, index) => {
                  const current = attributeValues?.[index];
                  const kind = current?.kind ?? 'text';
                  const showEnumValues = kind === 'enum' || kind === 'multi-enum';
                  const showNumericFields = kind === 'number';
                  const showRegex = kind === 'text';
                  const showColorValues = kind === 'color';

                  return (
                    <Box
                      key={field.id}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 2,
                        p: 2,
                      }}
                    >
                      <Stack spacing={2}>
                        <Stack direction="row" alignItems="center" justifyContent="space-between">
                          <Typography fontWeight={600}>ویژگی #{index + 1}</Typography>
                          <IconButton aria-label="remove attribute" onClick={() => remove(index)}>
                            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24">
                              <path
                                fill="currentColor"
                                d="m12 13.414l4.95 4.95l1.414-1.414L13.414 12l4.95-4.95l-1.414-1.414L12 10.586L7.05 5.636L5.636 7.05L10.586 12l-4.95 4.95l1.414 1.414z"
                              />
                            </svg>
                          </IconButton>
                        </Stack>

                        <Grid container spacing={2}>
                          <Grid size={{ xs: 12, md: 4 }}>
                            <Field.Text name={`attributes.${index}.key`} label="شناسه ویژگی *" inputProps={{ dir: 'ltr' }} />
                          </Grid>
                          <Grid size={{ xs: 12, md: 4 }}>
                            <Field.Text name={`attributes.${index}.label`} label="برچسب ویژگی *" />
                          </Grid>
                          <Grid size={{ xs: 12, md: 4 }}>
                            <Field.Select name={`attributes.${index}.kind`} label="نوع ویژگی *">
                              {ATTRIBUTE_KIND_VALUES.map((value) => (
                                <MenuItem key={value} value={value}>
                                  {ATTRIBUTE_KIND_LABEL[value]}
                                </MenuItem>
                              ))}
                            </Field.Select>
                          </Grid>
                        </Grid>

                        {showEnumValues ? (
                          <Field.Text
                            name={`attributes.${index}.enumValuesText`}
                            label="گزینه‌ها"
                            multiline
                            minRows={3}
                            helperText="هر گزینه را در یک خط جداگانه وارد کنید"
                          />
                        ) : null}

                        {showNumericFields ? (
                          <Grid container spacing={2}>
                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`attributes.${index}.min`}
                                label="حداقل"
                                inputProps={{ inputMode: 'decimal', dir: 'ltr' }}
                              />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`attributes.${index}.max`}
                                label="حداکثر"
                                inputProps={{ inputMode: 'decimal', dir: 'ltr' }}
                              />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text name={`attributes.${index}.unit`} label="واحد اندازه‌گیری" />
                            </Grid>
                          </Grid>
                        ) : null}

                        {showRegex ? (
                          <Field.Text
                            name={`attributes.${index}.regex`}
                            label="الگوی مجاز (Regex)"
                            helperText="در صورت نیاز، الگوی مجاز برای مقدار را وارد کنید"
                            inputProps={{ dir: 'ltr' }}
                          />
                        ) : null}

                        {showColorValues ? (
                          <ColorValuesEditor control={control} attributeIndex={index} />
                        ) : null}

                        <Divider />

                        <Grid container spacing={2}>
                          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <Field.Switch name={`attributes.${index}.required`} label="فیلد اجباری" />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <Field.Switch name={`attributes.${index}.variant`} label="مؤلفۀ متغیر" />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <Field.Switch name={`attributes.${index}.filterable`} label="قابل فیلتر" />
                          </Grid>
                          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                            <Field.Switch name={`attributes.${index}.searchable`} label="قابل جستجو" />
                          </Grid>
                        </Grid>
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            </CardContent>
          </Card>

          <Box>
            <Button
              type="submit"
              variant="contained"
              disabled={isSubmitting}
              startIcon={isSubmitting ? <CircularProgress size={18} color="inherit" /> : null}
            >
              {isSubmitting ? 'در حال ذخیره...' : isUpdate ? 'ذخیره تغییرات' : 'ایجاد نوع محصول'}
            </Button>
          </Box>
        </Stack>


        <AIProductTypeChatDialog
          title='ذخیره نوع محصول با هوش مصنوعی'
          open={llm}
          onClose={() => setLLM(false)}
          append={append}
          remove={remove}
          createEmptyAttribute={() => append(createEmptyAttribute())}
          schema={productTypeSchema}
          productTypesData={productTypesData}
        />

        <Button
          size='large'
          variant='contained'
          onClick={() => setLLM(true)}
          startIcon={<svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 40 40">
            <g fill="none">
              <path fill="#ffe236" stroke="#231f20" strokeMiterlimit={10} d="M29.28 23.36c2.47-2.28 3.72-5.7 3.72-9.86c0-7.8-4.33-13-13-13S7 5.7 7 13.5c0 4.16 1.25 7.58 3.72 9.86c-3.43 2.5-5.16 6.64-5.16 11.81q0 4.34 14.44 4.33t14.44-4.33c0-5.17-1.73-9.31-5.16-11.81Z" strokeWidth={1}></path>
              <path stroke="#fff" strokeLinecap="round" strokeLinejoin="round" d="M24.8 4.21A6.7 6.7 0 0 1 28 6.56" strokeWidth={1}></path>
              <path stroke="#231f20" strokeLinecap="round" strokeMiterlimit={10} d="M20.47.5a5 5 0 0 0-3.6 5.6c.52 2.67 5.08 2.33 4.53-.46c-.29-1.43-1.87-.7-1.87-.7" strokeWidth={1}></path>
              <path fill="#231f20" d="M12.77 12.78a2.17 2.17 0 1 0 4.34 0a2.17 2.17 0 0 0-4.34 0m10.12 0a2.17 2.17 0 1 0 4.34 0a2.17 2.17 0 0 0-4.34 0"></path>
              <path stroke="#231f20" strokeLinecap="round" strokeMiterlimit={10} d="M15.67 17.83A6.3 6.3 0 0 0 20 19.28a6.3 6.3 0 0 0 4.33-1.45" strokeWidth={1}></path>
              <path fill="#48eeff" stroke="#231f20" strokeMiterlimit={10} d="M20 26.5a17.5 17.5 0 0 1-5.32-.81a5.8 5.8 0 0 0-.46 2.25c0 3.2 1.93 5.78 5.78 5.78s5.78-2.58 5.78-5.78a5.8 5.8 0 0 0-.46-2.25a17.5 17.5 0 0 1-5.32.81Z" strokeWidth={1}></path>
            </g>
          </svg>}
          sx={{
            position: 'fixed',
            left: 0,
            right: 0,
            mx: 'auto',
            my: 2,
            bottom: 0,
            maxWidth: 200
          }}>
          هوش مصنوعی
        </Button>
      </Form>
    </Container>
  );
}

function ColorValuesEditor({ control, attributeIndex }: ColorValuesEditorProps): JSX.Element {
  const { fields, append, remove } = useFieldArray({
    control,
    name: `attributes.${attributeIndex}.colorValues` as const,
  });

  return (
    <Stack spacing={2}>
      {fields.length === 0 ? (
        <Typography color="text.secondary">برای این ویژگی هنوز رنگی تعریف نشده است.</Typography>
      ) : null}

      {fields.map((field, colorIndex) => (
        <ColorValueItem
          key={field.id}
          control={control}
          attributeIndex={attributeIndex}
          colorIndex={colorIndex}
          onRemove={() => remove(colorIndex)}
          canRemove={fields.length > 1}
        />
      ))}

      <Button
        type="button"
        variant="outlined"
        onClick={() => append(createEmptyColorValue())}
        startIcon={
          <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M12 5c.414 0 .75.336.75.75V11.25H18c.414 0 .75.336.75.75s-.336.75-.75.75h-5.25V18c0 .414-.336.75-.75.75s-.75-.336-.75-.75v-5.25H6c-.414 0-.75-.336-.75-.75s.336-.75.75-.75h5.25V5.75c0-.414.336-.75.75-.75"
            />
          </svg>
        }
      >
        افزودن رنگ جدید
      </Button>
    </Stack>
  );
}

function ColorValueItem({ control, attributeIndex, colorIndex, onRemove, canRemove }: ColorValueItemProps): JSX.Element {
  const swatchName = `attributes.${attributeIndex}.colorValues.${colorIndex}.swatches` as const;
  const { fields: swatchFields, append, remove } = useFieldArray({ control, name: swatchName });

  const swatchLimitReached = swatchFields.length >= 6;

  return (
    <Box
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        p: 2,
      }}
    >
      <Stack spacing={2}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography fontWeight={600}>رنگ #{colorIndex + 1}</Typography>
          <IconButton aria-label="remove color" onClick={onRemove} disabled={!canRemove}>
            <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="m12 13.414l4.95 4.95l1.414-1.414L13.414 12l4.95-4.95l-1.414-1.414L12 10.586L7.05 5.636L5.636 7.05L10.586 12l-4.95 4.95l1.414 1.414z"
              />
            </svg>
          </IconButton>
        </Stack>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Field.Text
              name={`attributes.${attributeIndex}.colorValues.${colorIndex}.key`}
              label="شناسه رنگ *"
              inputProps={{ dir: 'ltr' }}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Field.Text name={`attributes.${attributeIndex}.colorValues.${colorIndex}.name`} label="نام نمایش" />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Field.Select
              name={`attributes.${attributeIndex}.colorValues.${colorIndex}.family`}
              label="خانواده رنگ"
            >
              {COLOR_FAMILY_OPTIONS.map((option) => (
                <MenuItem key={option.value || 'unset'} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Field.Select>
          </Grid>
        </Grid>

        <Grid container spacing={2}>
          <Grid size={{ xs: 12, md: 6 }}>
            <Field.Text
              name={`attributes.${attributeIndex}.colorValues.${colorIndex}.rtlName`}
              label="نام جایگزین (RTL)"
              helperText="در صورت نیاز، عنوان متفاوت برای نمایش فارسی وارد کنید"
            />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <Field.Switch
              name={`attributes.${attributeIndex}.colorValues.${colorIndex}.active`}
              label="فعال"
            />
          </Grid>
        </Grid>

        <Field.Text
          name={`attributes.${attributeIndex}.colorValues.${colorIndex}.aliases`}
          label="نام‌های مستعار"
          multiline
          minRows={2}
          helperText="هر نام را در خط جداگانه وارد کنید"
        />

        <Stack spacing={1}>
          <Typography variant="subtitle2">کدهای رنگ</Typography>
          <Stack spacing={1}>
            {swatchFields.map((swatch, swatchIndex) => (
              <Stack key={swatch.id} direction="row" spacing={1} alignItems="center">
                <Field.Text
                  name={`attributes.${attributeIndex}.colorValues.${colorIndex}.swatches.${swatchIndex}.value`}
                  label={`کد ${swatchIndex + 1}`}
                  inputProps={{ dir: 'ltr', placeholder: '#FFFFFF' }}
                  type='color'
                />
                <IconButton
                  aria-label="remove swatch"
                  onClick={() => remove(swatchIndex)}
                  disabled={swatchFields.length <= 1}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width={20} height={20} viewBox="0 0 24 24">
                    <path
                      fill="currentColor"
                      d="M6 6h12v2H6zm1 4h10l-.7 9.1A1 1 0 0 1 15.305 20h-6.61a1 1 0 0 1-.995-.9zM10 4h4v2h-4z"
                    />
                  </svg>
                </IconButton>
              </Stack>
            ))}
          </Stack>

          <Button
            type="button"
            variant="text"
            onClick={() => append({ value: '#FFFFFF' })}
            disabled={swatchLimitReached}
            sx={{ alignSelf: 'flex-start' }}
          >
            افزودن کد رنگ
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}

export default function ProductTypeSaveView(): JSX.Element {
  const searchParams = useSearchParams();
  const id = (searchParams?.get('id') ?? '').trim();
  const hasId = id.length > 0;

  const {
    data,
    error,
    isLoading,
  } = useSWR<ProductTypeApiResponse>(hasId ? `/api/catalog/product-types/${id}` : null, (url) => fetcher<ProductTypeApiResponse>(url), {
    revalidateOnFocus: false,
  });


  const {
    data: productTypesData,
    isLoading: productTypesLoading,
  } = useSWR<any>('/api/catalog/product-types', (url) => fetcher<any>(url), {
    revalidateOnFocus: false,
    keepPreviousData: true,
    revalidateIfStale: true
  });

  const defaultValues = useMemo(() => normalizeProductTypeResponse(data?.productType ?? null), [data]);

  if (isLoading && hasId && !data) {
    return (
      <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }
  if (productTypesLoading) {
    return (
      <Box sx={{ py: 6, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ py: 4 }}>
        <Alert severity="error">{error.message}</Alert>
      </Box>
    );
  }

  return <ProductTypeSaveForm defaultValues={defaultValues} productTypesData={productTypesData} />;
}
