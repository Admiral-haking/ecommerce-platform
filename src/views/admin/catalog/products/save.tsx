'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import useSWR, { mutate } from 'swr';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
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
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import { useFieldArray, useForm, useWatch, type FieldPath } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { useRouter, useSearchParams } from 'next/navigation';

import type { AttributeDef, AttributeKind, ColorFamily, ColorValue } from '@/catalog/models/ProductType';
import type { ProductStatus } from '@/catalog/models/Product';
import OfferBulkDialog from '@/components/admin/products/OfferBulkDialog';
import { Form, Field } from '@/components/hook-form';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';

import AttributeFields from './components/attribute-fields';
import AIProductChatDialog from './components/llm-text';
import Splash from '@/components/splash';

const PRICE_MODEL_OPTIONS = [
  { value: 'fixed', label: 'قیمت ثابت' },
  { value: 'per_unit', label: 'بر اساس واحد' },
] as const;

const UNIT_OPTIONS = [
  { value: 'unit', label: 'عدد' },
  { value: 'pair', label: 'جفت' },
  { value: 'kg', label: 'کیلوگرم' },
  { value: 'g', label: 'گرم' },
  { value: 'lb', label: 'پوند' },
  { value: 'oz', label: 'اونس' },
  { value: 'l', label: 'لیتر' },
  { value: 'ml', label: 'میلی‌لیتر' },
] as const;

const STATUS_OPTIONS: Array<{ value: ProductStatus; label: string }> = [
  { value: 'draft', label: 'پیش‌نویس' },
  { value: 'active', label: 'فعال' },
  { value: 'archived', label: 'آرشیو' },
];

type AttributeRecord = Record<string, unknown>;

type VariantDTO = {
  _id?: string;
  sku?: string;
  attributeValues?: Array<{ key: string; value: unknown }>;
  price?: { model?: 'fixed' | 'per_unit'; amount?: number; unitOfMeasure?: string };
  offer?: { amount?: number; startsAt?: string; endsAt?: string; label?: string } | null;
  inventory?: { trackingUnit?: string; quantity?: number; lowStockThreshold?: number };
  minimumOrderQuantity?: number;
  maximumOrderQuantity?: number;
  mediaIds?: string[] | null;
  barcode?: string | null;
  active?: boolean;
};

type ProductDTO = {
  id?: string;
  _id?: string;
  productTypeId?: string;
  title?: string;
  slug?: string;
  description?: string | null;
  brand?: string | null;
  status?: ProductStatus;
  showInCart?: boolean;
  attributeValues?: Array<{ key: string; value: unknown }>;
  variants?: VariantDTO[];
  categories?: string[];
};

type ProductTypeOption = {
  id: string;
  name: string;
  version?: number;
  attributes: AttributeDef[];
};

type CategoryOption = {
  id: string;
  name: string;
  path: string;
};

type ProductApiResponse = {
  product?: Record<string, unknown> | null;
};

type ProductTypesApiResponse = {
  productTypes?: Array<Record<string, unknown>>;
};

type CategoriesApiResponse = {
  categories?: Array<Record<string, unknown>>;
};

const ATTRIBUTE_KIND_VALUES: AttributeKind[] = ['text', 'number', 'boolean', 'enum', 'multi-enum', 'json', 'color'];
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

function ensureWeightVariantAttribute(attributes: AttributeDef[]): AttributeDef[] {
  const weightIndex = attributes.findIndex((attr) => attr.key === 'weightGrams');
  if (weightIndex >= 0) {
    const existing = attributes[weightIndex];
    const normalized: AttributeDef = {
      ...existing,
      key: 'weightGrams',
      label: existing.label?.trim() || 'وزن (گرم)',
      kind: 'number',
      variant: true,
      required: true,
      unit: existing.unit ?? 'g',
      min: existing.min ?? 1,
    };
    const next = [...attributes];
    next[weightIndex] = normalized;
    return next;
  }

  return [
    ...attributes,
    {
      key: 'weightGrams',
      label: 'وزن (گرم)',
      kind: 'number',
      variant: true,
      required: true,
      filterable: false,
      searchable: false,
      unit: 'g',
      min: 1,
    },
  ];
}

async function fetcher<T>(url: string): Promise<T> {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) {
    const message = (await response.text().catch(() => '')) || response.statusText;
    throw new Error(message || 'Failed to load data');
  }
  return (await response.json()) as T;
}

function normalizeColorValueResponse(input: unknown): ColorValue | null {
  if (typeof input !== 'object' || input === null) {
    return null;
  }
  const value = input as Record<string, unknown>;

  const key = typeof value.key === 'string' ? value.key : '';
  const name = typeof value.name === 'string' ? value.name : '';
  const swatches = Array.isArray(value.swatches)
    ? (value.swatches as unknown[])
      .map((swatch) => String(swatch))
      .map((swatch) => swatch.trim())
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

  const colorValue = {
    key,
    name,
    swatches,
    family,
    rtlName: typeof value.rtlName === 'string' && value.rtlName.trim().length > 0 ? value.rtlName.trim() : undefined,
    aliases,
    active: value.active === undefined ? true : Boolean(value.active),
  } satisfies ColorValue;

  return colorValue;
}

function normalizeAttributeResponse(input: unknown): AttributeDef | null {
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
    : [];

  const colorValues = Array.isArray(attribute.values)
    ? (attribute.values as unknown[])
      .map(normalizeColorValueResponse)
      .filter((value): value is ColorValue => value !== null)
    : [];

  const normalized = {
    key,
    label,
    kind,
    required: attribute.required === undefined ? undefined : Boolean(attribute.required),
    variant: attribute.variant === undefined ? undefined : Boolean(attribute.variant),
    filterable: attribute.filterable === undefined ? undefined : Boolean(attribute.filterable),
    searchable: attribute.searchable === undefined ? undefined : Boolean(attribute.searchable),
    enumValues: enumValues.length > 0 ? enumValues : undefined,
    values: colorValues.length > 0 ? colorValues : undefined,
    min: typeof attribute.min === 'number' ? attribute.min : undefined,
    max: typeof attribute.max === 'number' ? attribute.max : undefined,
    regex: typeof attribute.regex === 'string' ? attribute.regex : undefined,
    unit: typeof attribute.unit === 'string' ? attribute.unit : undefined,
  } satisfies AttributeDef;

  return normalized;
}

function normalizeProductTypeResponse(input: Record<string, unknown>): ProductTypeOption {
  const attributes = Array.isArray(input.attributes)
    ? (input.attributes as unknown[])
      .map(normalizeAttributeResponse)
      .filter((attr): attr is AttributeDef => attr !== null)
    : [];

  return {
    id:
      typeof input.id === 'string'
        ? input.id
        : typeof input._id === 'string'
          ? input._id
          : '',
    name: typeof input.name === 'string' ? input.name : '',
    version: typeof input.version === 'number' ? input.version : undefined,
    attributes,
  } satisfies ProductTypeOption;
}

function normalizeAttributeValueArray(input: unknown): Array<{ key: string; value: unknown }> {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .map((item) => {
      if (typeof item !== 'object' || item === null) return null;
      const record = item as Record<string, unknown>;
      const key = typeof record.key === 'string' ? record.key : '';
      if (!key) return null;
      return { key, value: record.value };
    })
    .filter((value): value is { key: string; value: unknown } => value !== null);
}

function normalizeVariantResponse(input: unknown): VariantDTO | null {
  if (typeof input !== 'object' || input === null) {
    return null;
  }
  const variant = input as Record<string, unknown>;

  const price = typeof variant.price === 'object' && variant.price !== null
    ? ((): VariantDTO['price'] => {
      const priceRecord = variant.price as Record<string, unknown>;
      const model = priceRecord.model === 'per_unit' ? 'per_unit' : 'fixed';
      const amount = typeof priceRecord.amount === 'number' ? priceRecord.amount : undefined;
      const unit = typeof priceRecord.unitOfMeasure === 'string' ? priceRecord.unitOfMeasure : undefined;
      return { model, amount, unitOfMeasure: unit };
    })()
    : undefined;

  const inventory = typeof variant.inventory === 'object' && variant.inventory !== null
    ? ((): VariantDTO['inventory'] => {
      const inventoryRecord = variant.inventory as Record<string, unknown>;
      const trackingUnit = typeof inventoryRecord.trackingUnit === 'string' ? inventoryRecord.trackingUnit : undefined;
      const quantity = typeof inventoryRecord.quantity === 'number' ? inventoryRecord.quantity : undefined;
      const lowStockThreshold = typeof inventoryRecord.lowStockThreshold === 'number'
        ? inventoryRecord.lowStockThreshold
        : undefined;
      return { trackingUnit, quantity, lowStockThreshold };
    })()
    : undefined;

  const offer = typeof variant.offer === 'object' && variant.offer !== null
    ? ((): VariantDTO['offer'] => {
      const offerRecord = variant.offer as Record<string, unknown>;
      const amount = typeof offerRecord.amount === 'number' ? offerRecord.amount : undefined;
      const startsAt = typeof offerRecord.startsAt === 'string' ? offerRecord.startsAt : undefined;
      const endsAt = typeof offerRecord.endsAt === 'string' ? offerRecord.endsAt : undefined;
      const label = typeof offerRecord.label === 'string' ? offerRecord.label : undefined;
      return { amount, startsAt, endsAt, label };
    })()
    : undefined;

  const minimumOrderQuantityValue = (variant as Record<string, unknown>).minimumOrderQuantity;
  const maximumOrderQuantityValue = (variant as Record<string, unknown>).maximumOrderQuantity;
  const minimumOrderQuantity =
    typeof minimumOrderQuantityValue === 'number' ? minimumOrderQuantityValue : undefined;
  const maximumOrderQuantity =
    typeof maximumOrderQuantityValue === 'number' ? maximumOrderQuantityValue : undefined;

  const sku = typeof variant.sku === 'string' ? variant.sku : undefined;

  if (!sku) {
    return null;
  }

  return {
    _id: typeof variant._id === 'string' ? variant._id : undefined,
    sku,
    attributeValues: normalizeAttributeValueArray(variant.attributeValues),
    price,
    offer,
    inventory,
    minimumOrderQuantity,
    maximumOrderQuantity,
    mediaIds: Array.isArray(variant.mediaIds)
      ? (variant.mediaIds as unknown[]).map((id) => String(id))
      : undefined,
    barcode: typeof variant.barcode === 'string' ? variant.barcode : undefined,
    active: variant.active === undefined ? undefined : Boolean(variant.active),
  } satisfies VariantDTO;
}

function normalizeProductResponse(product: Record<string, unknown> | null | undefined): ProductDTO | null {
  if (!product) {
    return null;
  }

  const statusValue = typeof product.status === 'string' ? (product.status as ProductStatus) : undefined;
  const status: ProductStatus | undefined = statusValue && ['draft', 'active', 'archived'].includes(statusValue)
    ? statusValue
    : undefined;

  const variants = Array.isArray(product.variants)
    ? (product.variants as unknown[])
      .map(normalizeVariantResponse)
      .filter((variant): variant is VariantDTO => variant !== null)
    : [];

  const categories = Array.isArray(product.categories)
    ? (product.categories as unknown[]).map((value) => String(value))
    : [];

  return {
    id:
      typeof product.id === 'string'
        ? product.id
        : typeof product._id === 'string'
          ? product._id
          : undefined,
    _id: typeof product._id === 'string' ? product._id : undefined,
    productTypeId: typeof product.productTypeId === 'string' ? product.productTypeId : undefined,
    title: typeof product.title === 'string' ? product.title : undefined,
    slug: typeof product.slug === 'string' ? product.slug : undefined,
    description: typeof product.description === 'string' ? product.description : undefined,
    brand: typeof product.brand === 'string' ? product.brand : undefined,
    status,
    showInCart: typeof product.showInCart === 'boolean' ? product.showInCart : undefined,
    attributeValues: normalizeAttributeValueArray(product.attributeValues),
    variants,
    categories,
  } satisfies ProductDTO;
}

type VariantFormValue = {
  sku: string;
  active: boolean;
  priceModel: 'fixed' | 'per_unit';
  priceAmount?: number;
  priceUnit?: string;
  inventoryTracking: string;
  inventoryQuantity?: number;
  inventoryLowStock?: number;
  minimumOrderQuantity?: number;
  maximumOrderQuantity?: number;
  barcode?: string;
  offerEnabled: boolean;
  offerAmount?: number;
  offerStartsAt?: string;
  offerEndsAt?: string;
  offerLabel?: string;
  mediaIds: string[];
  attributeValues: AttributeRecord;
};

type ProductFormValues = {
  productTypeId: string;
  title: string;
  slug: string;
  description: string;
  brand: string;
  status: ProductStatus;
  showInCart: boolean;
  attributeValues: AttributeRecord;
  categories: string[];
  variants: VariantFormValue[];
};

type BulkPrice = { model: 'fixed' | 'per_unit'; amount: number; unitOfMeasure?: string };
type BulkOffer = { amount: number; startsAt?: Date; endsAt?: Date; label?: string };
type BulkVariant = { sku: string; price: BulkPrice; offer?: BulkOffer; active: boolean };

interface ProductSaveFormProps {
  defaultValues?: ProductDTO | null;
  productTypes: ProductTypeOption[];
  categories: CategoryOption[];
}

const productSchema = z.object({
  productTypeId: z.string().min(1, 'نوع محصول را انتخاب کنید'),
  title: z.string().trim().min(1, 'عنوان محصول الزامی است'),
  slug: z.string().trim().min(1, 'شناسه محصول الزامی است'),
  description: z.string().optional().default(''),
  brand: z.string().optional().default(''),
  status: z.enum(['draft', 'active', 'archived']),
  showInCart: z.boolean().optional().default(false),
  categories: z.array(z.string()).optional().default([]),
  attributeValues: z.record(z.any(), z.any()).optional().default({}),
  variants: z
    .array(
      z
        .object({
          sku: z.string().trim().min(1, 'شناسه واریانت الزامی است'),
          active: z.boolean().optional(),
          priceModel: z.enum(['fixed', 'per_unit']),
          priceAmount: z.number({ error: 'قیمت پایه واریانت را وارد کنید' }).nonnegative('قیمت نباید منفی باشد'),
          priceUnit: z.string().optional(),
          inventoryTracking: z.string().min(1, 'واحد موجودی را انتخاب کنید'),
          inventoryQuantity: z
            .number({ error: 'تعداد موجودی الزامی است' })
            .nonnegative('موجودی نباید منفی باشد'),
          inventoryLowStock: z.number().nonnegative('حد آستانه نمی‌تواند منفی باشد').optional(),
          minimumOrderQuantity: z.number().positive('حداقل مقدار سفارش باید بیشتر از صفر باشد').optional(),
          maximumOrderQuantity: z.number().positive('حداکثر مقدار سفارش باید بیشتر از صفر باشد').optional(),
          barcode: z.string().max(120, 'حداکثر ۱۲۰ کاراکتر').optional(),
          offerEnabled: z.boolean().optional(),
          offerAmount: z.number().nonnegative('مقدار تخفیف نباید منفی باشد').optional(),
          offerStartsAt: z.string().optional(),
          offerEndsAt: z.string().optional(),
          offerLabel: z.string().max(120, 'حداکثر ۱۲۰ کاراکتر').optional(),
          mediaIds: z.array(z.string().trim().min(1)).optional().default([]),
          attributeValues: z.record(z.any(), z.any()).optional().default({}),
        })
        .superRefine((variant, ctx) => {
          if (variant.offerEnabled && (variant.offerAmount === undefined || Number.isNaN(variant.offerAmount))) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'مقدار تخفیف الزامی است',
              path: ['offerAmount'],
            });
          }
          if (variant.offerEnabled && variant.offerStartsAt && variant.offerEndsAt) {
            const start = new Date(variant.offerStartsAt);
            const end = new Date(variant.offerEndsAt);
            if (!Number.isNaN(start.valueOf()) && !Number.isNaN(end.valueOf()) && start > end) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: 'تاریخ پایان باید بعد از تاریخ شروع باشد',
                path: ['offerEndsAt'],
              });
            }
          }
          if (
            variant.minimumOrderQuantity !== undefined &&
            variant.maximumOrderQuantity !== undefined &&
            variant.minimumOrderQuantity > variant.maximumOrderQuantity
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'حداقل مقدار سفارش نمی‌تواند بیشتر از حداکثر باشد',
              path: ['minimumOrderQuantity'],
            });
          }
        }),
    )
    .min(1, 'حداقل یک واریانت لازم است'),
});

function attributeDefaultValue(def: AttributeDef): string | number | boolean | string[] | undefined {
  switch (def.kind) {
    case 'text':
      return '';
    case 'number':
      return undefined;
    case 'boolean':
      return false;
    case 'enum':
      return '';
    case 'multi-enum':
      return [];
    case 'json':
      return '';
    case 'color':
      return '';
    default:
      return undefined;
  }
}

function adaptAttributeValue(def: AttributeDef, value: unknown): unknown {
  if (value === undefined || value === null) {
    return attributeDefaultValue(def);
  }

  switch (def.kind) {
    case 'text':
      return String(value ?? '');
    case 'number':
      if (typeof value === 'number') return value;
      if (typeof value === 'string' && value.trim().length === 0) return undefined;
      return Number(value);
    case 'boolean':
      return Boolean(value);
    case 'enum':
      return String(value);
    case 'multi-enum':
      if (Array.isArray(value)) {
        return value.map((item) => String(item));
      }
      return value != null ? [String(value)] : [];
    case 'json':
      try {
        return JSON.stringify(value, null, 2);
      } catch {
        return typeof value === 'string' ? value : JSON.stringify(value);
      }
    case 'color':
      if (typeof value === 'string') {
        return value;
      }
      if (typeof value === 'object' && value !== null && 'key' in (value as Record<string, unknown>)) {
        const key = (value as { key?: string }).key;
        return key ?? '';
      }
      return '';
    default:
      return value;
  }
}

function attributesArrayToRecord(
  attributes: Array<{ key: string; value: unknown }> | undefined,
  defs: AttributeDef[],
): AttributeRecord {
  const map = new Map<string, unknown>();
  (attributes ?? []).forEach((item) => {
    map.set(item.key, item.value);
  });

  const record: AttributeRecord = {};
  defs.forEach((def) => {
    record[def.key] = adaptAttributeValue(def, map.get(def.key));
  });
  return record;
}

function formatDateTimeInput(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return '';
  const tzOffset = date.getTimezoneOffset() * 60000;
  const localISO = new Date(date.valueOf() - tzOffset).toISOString();
  return localISO.slice(0, 16);
}

function formatDateObjectToInput(date?: Date | null): string {
  if (!date) return '';
  return formatDateTimeInput(date.toISOString());
}

function parseDateInput(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return undefined;
  return parsed;
}

function createEmptyVariant(attributes: AttributeDef[]): VariantFormValue {
  const attributeValues: AttributeRecord = {};
  attributes.forEach((attr) => {
    attributeValues[attr.key] = attributeDefaultValue(attr);
  });

  return {
    sku: '',
    active: true,
    priceModel: 'fixed',
    priceAmount: undefined,
    priceUnit: 'unit',
    inventoryTracking: 'unit',
    inventoryQuantity: undefined,
    inventoryLowStock: undefined,
    minimumOrderQuantity: undefined,
    maximumOrderQuantity: undefined,
    barcode: '',
    offerEnabled: false,
    offerAmount: undefined,
    offerStartsAt: '',
    offerEndsAt: '',
    offerLabel: '',
    mediaIds: [],
    attributeValues,
  };
}

function trimmedOrUndefined(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildDefaultValues(
  product: ProductDTO | null | undefined,
  productTypes: ProductTypeOption[],
): ProductFormValues {
  const initialTypeId = product?.productTypeId ?? product?.['productTypeId'] ?? '';
  const resolvedTypeId = initialTypeId || productTypes[0]?.id || '';
  const productType = productTypes.find((item) => item.id === resolvedTypeId);
  const globalAttributes = productType?.attributes.filter((attr) => !attr.variant) ?? [];
  const variantAttributes = ensureWeightVariantAttribute(
    productType?.attributes.filter((attr) => attr.variant) ?? [],
  );

  const attributeValues = attributesArrayToRecord(product?.attributeValues, globalAttributes);

  const variants: VariantFormValue[] = (product?.variants ?? []).map((variant) => {
    const attributeValuesRecord = attributesArrayToRecord(variant.attributeValues, variantAttributes);
    return {
      sku: variant.sku ?? '',
      active: variant.active ?? true,
      priceModel: variant.price?.model ?? 'fixed',
      priceAmount: variant.price?.amount,
      priceUnit: variant.price?.unitOfMeasure,
      inventoryTracking: variant.inventory?.trackingUnit ?? 'unit',
      inventoryQuantity: variant.inventory?.quantity,
      inventoryLowStock: variant.inventory?.lowStockThreshold ?? undefined,
      minimumOrderQuantity: variant.minimumOrderQuantity,
      maximumOrderQuantity: variant.maximumOrderQuantity,
      barcode: variant.barcode ?? '',
      offerEnabled: Boolean(variant.offer),
      offerAmount: variant.offer?.amount ?? undefined,
      offerStartsAt: formatDateTimeInput(variant.offer?.startsAt ?? undefined),
      offerEndsAt: formatDateTimeInput(variant.offer?.endsAt ?? undefined),
      offerLabel: variant.offer?.label ?? '',
      mediaIds: Array.isArray(variant.mediaIds) ? variant.mediaIds.map((id) => String(id)) : [],
      attributeValues: attributeValuesRecord,
    };
  });

  if (variants.length === 0) {
    variants.push(createEmptyVariant(variantAttributes));
  }

  return {
    productTypeId: resolvedTypeId,
    title: product?.title ?? '',
    slug: product?.slug ?? '',
    description: product?.description ?? '',
    brand: product?.brand ?? '',
    status: product?.status ?? 'draft',
    showInCart: product?.showInCart ?? false,
    attributeValues,
    categories: (product?.categories ?? []).map(String),
    variants,
  };
}

function buildAttributePayload(
  record: AttributeRecord,
  defs: AttributeDef[],
  setFieldError: (field: string, message: string) => void,
  fieldPrefix: string,
): { success: boolean; data: Array<{ key: string; value: unknown }> } {
  const data: Array<{ key: string; value: unknown }> = [];
  let success = true;

  defs.forEach((def) => {
    const raw = record?.[def.key];
    const fieldName = `${fieldPrefix}.${def.key}`;

    const pushValue = (value: unknown) => {
      data.push({ key: def.key, value });
    };

    switch (def.kind) {
      case 'text': {
        const value = typeof raw === 'string' ? raw.trim() : raw == null ? '' : String(raw).trim();
        if (!value && def.required) {
          setFieldError(fieldName, 'این فیلد الزامی است');
          success = false;
        } else if (value) {
          pushValue(value);
        }
        break;
      }
      case 'number': {
        let numberValue: number | undefined;
        if (typeof raw === 'number') {
          numberValue = raw;
        } else if (typeof raw === 'string' && raw.trim().length > 0) {
          const parsed = Number(raw);
          if (!Number.isNaN(parsed)) numberValue = parsed;
        }
        if (numberValue === undefined) {
          if (def.required) {
            setFieldError(fieldName, 'عدد معتبر وارد کنید');
            success = false;
          }
        } else {
          pushValue(numberValue);
        }
        break;
      }
      case 'boolean': {
        const value = Boolean(raw);
        if (value || def.required) {
          pushValue(value);
        }
        break;
      }
      case 'enum': {
        const value = typeof raw === 'string' ? raw : raw != null ? String(raw) : '';
        if (!value) {
          if (def.required) {
            setFieldError(fieldName, 'یکی از گزینه‌ها را انتخاب کنید');
            success = false;
          }
        } else if (!def.enumValues || def.enumValues.includes(value)) {
          pushValue(value);
        } else {
          setFieldError(fieldName, 'گزینه انتخاب‌شده معتبر نیست');
          success = false;
        }
        break;
      }
      case 'multi-enum': {
        const values: string[] = Array.isArray(raw)
          ? raw.map((item) => String(item))
          : raw != null
            ? [String(raw)]
            : [];
        const filtered = values.filter(Boolean);
        if (filtered.length === 0) {
          if (def.required) {
            setFieldError(fieldName, 'حداقل یک گزینه را انتخاب کنید');
            success = false;
          }
        } else {
          pushValue(filtered);
        }
        break;
      }
      case 'json': {
        if (typeof raw === 'string' && raw.trim().length > 0) {
          try {
            pushValue(JSON.parse(raw));
          } catch {
            setFieldError(fieldName, 'ساختار JSON معتبر نیست');
            success = false;
          }
        } else if (def.required) {
          setFieldError(fieldName, 'این فیلد الزامی است');
          success = false;
        }
        break;
      }
      case 'color': {
        const value = typeof raw === 'string' ? raw.trim() : '';
        if (!value) {
          if (def.required) {
            setFieldError(fieldName, 'انتخاب رنگ الزامی است');
            success = false;
          }
          break;
        }
        const validKeys = (def.values ?? []).map((color) => color.key);
        if (validKeys.length > 0 && !validKeys.includes(value)) {
          setFieldError(fieldName, 'رنگ انتخاب‌شده معتبر نیست');
          success = false;
          break;
        }
        pushValue(value);
        break;
      }
      default:
        break;
    }
  });

  return { success, data };
}

function ProductSaveForm({ defaultValues = null, productTypes, categories }: ProductSaveFormProps) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [offerDialogOpen, setOfferDialogOpen] = useState<boolean>(false);

  const [llmProductDialog, setLlmProductDialog] = useState(false);

  const [selectedVariant, setSelectedVariant] = useState(-1)

  const methods = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema as any),
    defaultValues: buildDefaultValues(defaultValues ?? undefined, productTypes),
  });

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { isSubmitting },
  } = methods;

  const productTypeId = useWatch({ control, name: 'productTypeId' });
  const previousProductTypeIdRef = useRef<string | undefined>(productTypeId);
  const variantsWatch = useWatch({ control, name: 'variants', defaultValue: [] as VariantFormValue[] });

  const dialogVariants = useMemo(() => {
    return (variantsWatch ?? []).map((variant) => {
      const priceAmount = Number(variant?.priceAmount ?? 0);
      const offerEnabled = Boolean(variant?.offerEnabled);
      const offerAmount = Number(variant?.offerAmount ?? 0);
      const startsAtDate = parseDateInput(variant?.offerStartsAt);
      const endsAtDate = parseDateInput(variant?.offerEndsAt);

      const price: BulkPrice = {
        model: variant?.priceModel ?? 'fixed',
        amount: Number.isFinite(priceAmount) ? priceAmount : 0,
        unitOfMeasure: variant?.priceUnit || undefined,
      };

      return {
        sku: variant?.sku ?? '',
        active: variant?.active ?? true,
        price,
        offer:
          offerEnabled && (offerAmount > 0 || startsAtDate || endsAtDate || (variant?.offerLabel ?? '').trim())
            ? {
              amount: Number.isFinite(offerAmount) ? offerAmount : 0,
              label: variant?.offerLabel?.trim() || undefined,
              startsAt: startsAtDate,
              endsAt: endsAtDate,
            }
            : undefined,
      } satisfies BulkVariant;
    });
  }, [variantsWatch]);

  const productType = useMemo(() => productTypes.find((item) => item.id === productTypeId), [productTypeId, productTypes]);
  const globalAttributes = useMemo(() => productType?.attributes.filter((attr) => !attr.variant) ?? [], [productType]);
  const variantAttributes = useMemo(
    () => ensureWeightVariantAttribute(productType?.attributes.filter((attr) => attr.variant) ?? []),
    [productType],
  );
  const isEditing = Boolean(defaultValues?.id || defaultValues?._id);

  const { fields: variantFields, append, remove } = useFieldArray({ control, name: 'variants' });
  const variantFieldIds = useMemo(() => variantFields.map((field) => field.id).join('|'), [variantFields]);

  const handleBulkOfferApply = (updatedVariants: BulkVariant[]) => {
    updatedVariants.forEach((variant, index) => {
      const offer = variant.offer;
      const hasOffer = Boolean(offer && (offer.amount > 0 || offer.label || offer.startsAt || offer.endsAt));

      setValue(`variants.${index}.offerEnabled`, hasOffer, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
      setValue(`variants.${index}.offerAmount`, offer?.amount ?? 0, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
      setValue(`variants.${index}.offerLabel`, offer?.label ?? '', { shouldDirty: true, shouldTouch: true });
      setValue(
        `variants.${index}.offerStartsAt`,
        offer?.startsAt ? formatDateObjectToInput(offer.startsAt) : '',
        { shouldDirty: true, shouldTouch: true, shouldValidate: true },
      );
      setValue(
        `variants.${index}.offerEndsAt`,
        offer?.endsAt ? formatDateObjectToInput(offer.endsAt) : '',
        { shouldDirty: true, shouldTouch: true, shouldValidate: true },
      );
    });

    clearErrors('variants');
    setOfferDialogOpen(false);
  };

  useEffect(() => {
    reset(buildDefaultValues(defaultValues ?? undefined, productTypes));
    setFormError(null);
  }, [defaultValues, productTypes, reset]);

  useEffect(() => {
    if (!productTypeId) {
      previousProductTypeIdRef.current = productTypeId;
      return;
    }

    const previousTypeId = previousProductTypeIdRef.current;
    if (previousTypeId === productTypeId) {
      previousProductTypeIdRef.current = productTypeId;
      return;
    }

    const nextProductType = productTypes.find((type) => type.id === productTypeId);
    if (!nextProductType) {
      previousProductTypeIdRef.current = productTypeId;
      return;
    }

    if (isEditing) {
      toast.warning('نوع محصول تغییر کرد. ویژگی‌ها و واریانت‌ها بر اساس نوع جدید بازنشانی شدند، لطفاً بررسی کنید.');
    }

    const currentValues = methods.getValues();
    const nextGlobalAttributes = nextProductType.attributes.filter((attr) => !attr.variant);
    const nextVariantAttributes = ensureWeightVariantAttribute(
      nextProductType.attributes.filter((attr) => attr.variant),
    );

    const nextAttributeValues: AttributeRecord = {};
    nextGlobalAttributes.forEach((attr) => {
      const existing = (currentValues.attributeValues as AttributeRecord | undefined)?.[attr.key];
      nextAttributeValues[attr.key] =
        existing !== undefined ? existing : attributeDefaultValue(attr);
    });

    const nextVariants = (currentValues.variants ?? []).map((variant) => {
      const existingAttributes = (variant.attributeValues ?? {}) as AttributeRecord;
      const updatedAttributes: AttributeRecord = {};
      nextVariantAttributes.forEach((attr) => {
        const existing = existingAttributes[attr.key];
        updatedAttributes[attr.key] =
          existing !== undefined ? existing : attributeDefaultValue(attr);
      });
      return {
        ...variant,
        attributeValues: updatedAttributes,
      };
    });

    if (nextVariants.length === 0) {
      nextVariants.push(createEmptyVariant(nextVariantAttributes));
    }

    previousProductTypeIdRef.current = productTypeId;

    methods.reset(
      {
        ...currentValues,
        productTypeId,
        attributeValues: nextAttributeValues,
        variants: nextVariants,
      },
      {
        keepDirty: false,
        keepTouched: false,
      },
    );
  }, [productTypeId, productTypes, methods, isEditing]);

  useEffect(() => {
    if (!productType) return;

    const attributeValues: AttributeRecord = {};
    globalAttributes.forEach((attr) => {
      attributeValues[attr.key] = attributeDefaultValue(attr);
    });

    methods.setValue('attributeValues', {
      ...attributeValues,
      ...methods.getValues('attributeValues'),
    });
  }, [productType, globalAttributes, methods]);

  useEffect(() => {
    variantFields.forEach((_, index) => {
      variantAttributes.forEach((attr) => {
        const path = `variants.${index}.attributeValues.${attr.key}`;
        const currentValue = methods.getValues(path as never);
        if (currentValue === undefined) {
          methods.setValue(path as FieldPath<ProductFormValues>, attributeDefaultValue(attr));
        }
      });
    });
  }, [variantAttributes, variantFieldIds, methods, variantFields]);

  async function onSubmit(values: ProductFormValues) {
    setFormError(null);
    clearErrors();

    const selectedProductType = productTypes.find((item) => item.id === values.productTypeId);
    if (!selectedProductType) {
      setFormError('نوع محصول انتخاب شده معتبر نیست.');
      return;
    }

    const globalAttributeResult = buildAttributePayload(
      values.attributeValues ?? {},
      selectedProductType.attributes.filter((attr) => !attr.variant),
      (field, message) => {
        setError(field as keyof ProductFormValues, { type: 'manual', message });
      },
      'attributeValues',
    );

    let hasError = !globalAttributeResult.success;

    const variantAttributeDefs = ensureWeightVariantAttribute(
      selectedProductType.attributes.filter((attr) => attr.variant),
    );

    const variantsPayload = values.variants.map((variant, index) => {
      const attributeResult = buildAttributePayload(
        variant.attributeValues ?? {},
        variantAttributeDefs,
        (field, message) => {
          setError(field as keyof ProductFormValues, { type: 'manual', message });
        },
        `variants.${index}.attributeValues`,
      );

      if (!attributeResult.success) {
        hasError = true;
      }

      const mediaIds = Array.isArray(variant.mediaIds)
        ? Array.from(new Set(variant.mediaIds.map((id) => id.trim()).filter(Boolean)))
        : [];

      const offerEnabled = variant.offerEnabled && variant.offerAmount !== undefined;

      const offer = offerEnabled
        ? {
          amount: variant.offerAmount ?? 0,
          startsAt: trimmedOrUndefined(variant.offerStartsAt),
          endsAt: trimmedOrUndefined(variant.offerEndsAt),
          label: trimmedOrUndefined(variant.offerLabel),
        }
        : undefined;

      return {
        sku: variant.sku.trim(),
        attributeValues: attributeResult.data,
        price: {
          model: variant.priceModel,
          amount: variant.priceAmount ?? 0,
          unitOfMeasure: trimmedOrUndefined(variant.priceUnit),
        },
        inventory: {
          trackingUnit: variant.inventoryTracking,
          quantity: variant.inventoryQuantity ?? 0,
          lowStockThreshold: variant.inventoryLowStock,
        },
        minimumOrderQuantity: variant.minimumOrderQuantity,
        maximumOrderQuantity: variant.maximumOrderQuantity,
        barcode: trimmedOrUndefined(variant.barcode),
        mediaIds: mediaIds.length > 0 ? mediaIds : undefined,
        offer,
        active: variant.active,
      };
    });

    if (hasError) {
      setFormError('لطفاً خطاهای مشخص‌شده در فرم را برطرف کنید.');
      return;
    }

    const payload = {
      productTypeId: values.productTypeId,
      title: values.title.trim(),
      slug: values.slug.trim(),
      description: trimmedOrUndefined(values.description),
      brand: trimmedOrUndefined(values.brand),
      status: values.status,
      showInCart: values.showInCart,
      attributeValues: globalAttributeResult.data,
      categories: values.categories ?? [],
      variants: variantsPayload,
    };

    const isUpdate = Boolean(defaultValues?.id || defaultValues?._id);
    const id = defaultValues?.id ?? defaultValues?._id;
    const url = isUpdate ? `/api/catalog/products/${id}` : '/api/catalog/products';
    const method = isUpdate ? 'PATCH' : 'POST';

    try {
      const response = await fetch(url, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const message = await response.text().catch(() => '');
        throw new Error(message || 'ذخیره محصول با خطا مواجه شد');
      }

      toast.success('محصول با موفقیت ذخیره شد');
      router.push('/admin/catalog/products');
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ذخیره محصول با خطا مواجه شد';
      setFormError(message);
    }
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ py: 4 }}>
        <Stack spacing={3}>


          <Form methods={methods as any} onSubmit={handleSubmit(onSubmit as any)}>

            <Stack gap={2} alignItems="center" justifyContent="space-between" direction="row">
              <Typography variant="h4">{defaultValues ? 'ویرایش محصول' : 'ایجاد محصول جدید'}</Typography>
              <Button type="submit" variant="contained" disabled={isSubmitting} startIcon={isSubmitting ? <CircularProgress size={20} /> : null}>
                ذخیره محصول
              </Button>
            </Stack>

            {formError && <Alert severity="error" action={<Button
              onClick={() => {
                setLlmProductDialog(true)
              }}
            >
              حل مشکل با هوش مصنوعی
            </Button>}>{formError}</Alert>}

            <Stack spacing={3} sx={{ my: 4 }}>
              <Card>
                <CardHeader title="اطلاعات اصلی" subheader="جزئیات عمومی محصول را تکمیل کنید" />
                <CardContent>
                  <Grid container spacing={2}>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.Select
                        name="productTypeId"
                        label="نوع محصول"
                        required
                        fullWidth
                      >
                        {productTypes.map((type) => (
                          <MenuItem key={type.id} value={type.id}>
                            {type.name}
                          </MenuItem>
                        ))}
                      </Field.Select>
                    </Grid>

                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.Select name="status" label="وضعیت" fullWidth>
                        {STATUS_OPTIONS.map((option) => (
                          <MenuItem key={option.value} value={option.value}>
                            {option.label}
                          </MenuItem>
                        ))}
                      </Field.Select>
                    </Grid>

                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.Switch name="showInCart" label="نمایش در صفحه سبد خرید" />
                    </Grid>

                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.Text name="title" label="عنوان" required fullWidth />
                    </Grid>

                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.Text name="slug" label="شناسه یکتا" required fullWidth helperText="برای استفاده در URL" />
                    </Grid>

                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.Text name="brand" label="برند" fullWidth />
                    </Grid>
                    <Grid size={{ xs: 12, md: 6 }}>
                      <Field.MultiSelect
                        name="categories"
                        label="دسته‌بندی‌ها"
                        options={categories.map((category) => ({
                          value: category.id,
                          label: `${category.name}`,
                        }))}
                        checkbox
                        chip
                        fullWidth
                      />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                      <Field.Text name="description" label="توضیحات" fullWidth multiline minRows={3} />
                    </Grid>


                  </Grid>
                </CardContent>
              </Card>

              {!!globalAttributes.length && <Card>
                <CardHeader title="ویژگی‌های عمومی" subheader="ویژگی‌های مرتبط با کل محصول" />
                <CardContent>
                  <AttributeFields attributes={globalAttributes} namePrefix="attributeValues" />
                </CardContent>
              </Card>}

              <CardHeader title="واریانت‌ها" subheader="انواع واریانت محصول را مدیریت کنید" action={
                <Button variant="outlined" onClick={() => setOfferDialogOpen(true)}>
                  اعمال تخفیف درصدی روی همه واریانت‌ها
                </Button>
              } />

              <Stack spacing={2}>

                {variantFields.map((field, index) => {
                  const variantValue = variantsWatch?.[index];
                  const basePrice = Number(variantValue?.priceAmount ?? 0);
                  const offerAmount = variantValue?.offerEnabled ? Number(variantValue?.offerAmount ?? 0) : 0;
                  const hasOfferPreview = Boolean(variantValue?.offerEnabled) && basePrice > 0 && offerAmount >= 0;
                  const discountedPrice = Math.max(0, basePrice - offerAmount);

                  return (
                    <Accordion
                      key={field.id}
                      expanded={index === selectedVariant}
                      onChange={(_, ex) => setSelectedVariant(ex ? index : -1)}
                    >
                      <AccordionSummary
                        expandIcon={<ExpandMoreIcon />}
                        aria-controls="panel1-content"
                        id="panel1-header"
                      >
                        <Stack direction="row" justifyContent="space-between" width="100%">
                          <Typography component="span">واریانت {index + 1}</Typography>

                          {variantFields.length > 1 ? (
                            <Box component="span" aria-label="remove variant" onClick={() => remove(index)}>
                              <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24">
                                <path fill="currentColor" d="M11.607 22h.787c2.707 0 4.06 0 4.941-.863c.88-.864.97-2.28 1.15-5.111l.26-4.081c.098-1.537.147-2.305-.295-2.792s-1.187-.487-2.679-.487H8.23c-1.491 0-2.237 0-2.679.487s-.392 1.255-.295 2.792l.26 4.08c.18 2.833.27 4.248 1.15 5.112S8.9 22 11.607 22" opacity={0.5}></path>
                                <path fill="currentColor" d="M3 6.524c0-.395.327-.714.73-.714h4.788c.006-.842.098-1.995.932-2.793A3.68 3.68 0 0 1 12 2a3.68 3.68 0 0 1 2.55 1.017c.834.798.926 1.951.932 2.793h4.788c.403 0 .73.32.73.714a.72.72 0 0 1-.73.714H3.73A.72.72 0 0 1 3 6.524"></path>
                              </svg>
                            </Box>
                          ) : null}
                        </Stack>
                      </AccordionSummary>
                      <AccordionDetails>
                        <Stack spacing={2}>
                          <Grid container spacing={2}>
                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text name={`variants.${index}.sku`} label="شناسه واریانت" required fullWidth />
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Select name={`variants.${index}.priceModel`} label="مدل قیمت" fullWidth>
                                {PRICE_MODEL_OPTIONS.map((option) => (
                                  <MenuItem key={option.value} value={option.value}>
                                    {option.label}
                                  </MenuItem>
                                ))}
                              </Field.Select>
                            </Grid>
                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`variants.${index}.priceAmount`}
                                label="قیمت پایه"
                                type="number"
                                fullWidth
                                required
                              />
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Select name={`variants.${index}.priceUnit`} label="واحد قیمت" fullWidth>
                                <MenuItem value="">بدون واحد</MenuItem>
                                {UNIT_OPTIONS.map((option) => (
                                  <MenuItem key={option.value} value={option.value}>
                                    {option.label}
                                  </MenuItem>
                                ))}
                              </Field.Select>
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Select name={`variants.${index}.inventoryTracking`} label="واحد موجودی" fullWidth>
                                {UNIT_OPTIONS.map((option) => (
                                  <MenuItem key={option.value} value={option.value}>
                                    {option.label}
                                  </MenuItem>
                                ))}
                              </Field.Select>
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`variants.${index}.inventoryQuantity`}
                                label="تعداد موجودی"
                                type="number"
                                required
                                fullWidth
                              />
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`variants.${index}.inventoryLowStock`}
                                label="هشدار موجودی"
                                type="number"
                                fullWidth
                                helperText="اختیاری"
                              />
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`variants.${index}.minimumOrderQuantity`}
                                label="حداقل مقدار سفارش"
                                type="number"
                                fullWidth
                                helperText="اختیاری"
                              />
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text
                                name={`variants.${index}.maximumOrderQuantity`}
                                label="حداکثر مقدار سفارش"
                                type="number"
                                fullWidth
                                helperText="اختیاری"
                              />
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Text name={`variants.${index}.barcode`} label="بارکد" fullWidth />
                            </Grid>

                            <Grid size={{ xs: 12, md: 4 }}>
                              <Field.Switch name={`variants.${index}.active`} label="فعال" />
                            </Grid>
                          </Grid>

                          <Divider />

                          <Stack spacing={2}>
                            <Typography variant="subtitle1">تخفیف و پیشنهاد</Typography>
                            <Field.Switch name={`variants.${index}.offerEnabled`} label="تخفیف فعال" />

                            <Grid container spacing={2}>
                              <Grid size={{ xs: 12, md: 4 }}>
                                <Field.Text
                                  name={`variants.${index}.offerAmount`}
                                  label="مقدار تخفیف"
                                  type="number"
                                  helperText="به تومان"
                                  fullWidth
                                />
                              </Grid>
                              <Grid size={{ xs: 12, md: 4 }}>
                                <Field.Text
                                  name={`variants.${index}.offerStartsAt`}
                                  label="شروع"
                                  type="datetime-local"
                                  fullWidth
                                />
                              </Grid>
                              <Grid size={{ xs: 12, md: 4 }}>
                                <Field.Text
                                  name={`variants.${index}.offerEndsAt`}
                                  label="پایان"
                                  type="datetime-local"
                                  fullWidth
                                />
                              </Grid>
                              <Grid size={{ xs: 12, md: 6 }}>
                                <Field.Text name={`variants.${index}.offerLabel`} label="برچسب" fullWidth />
                              </Grid>
                            </Grid>
                            {hasOfferPreview ? (
                              <Typography variant="body2" color="text.secondary">
                                <Box component="span" sx={{ textDecoration: 'line-through', mx: 1 }}>{`${basePrice.toLocaleString()} تومان`}</Box>
                                <Box component="span" sx={{ fontWeight: 600 }}>{`${discountedPrice.toLocaleString()} تومان`}</Box>
                              </Typography>
                            ) : null}
                          </Stack>

                          <Divider />

                          <Stack spacing={2}>
                            <Typography variant="subtitle1">تصاویر و رسانه‌های واریانت</Typography>
                            <Field.UploadImage
                              name={`variants.${index}.mediaIds`}
                              multiple
                              helperText="تصاویر واریانت را بارگذاری یا انتخاب کنید"
                            />
                          </Stack>

                          <Divider />

                          <Stack spacing={2}>
                            <Typography variant="subtitle1">ویژگی‌های واریانت</Typography>
                            <AttributeFields
                              attributes={variantAttributes}
                              namePrefix={`variants.${index}.attributeValues`}
                            />
                          </Stack>
                        </Stack>
                      </AccordionDetails>
                    </Accordion>
                  );
                })}

                <Button
                  type="button"
                  variant="outlined"
                  startIcon={
                    <svg xmlns="http://www.w3.org/2000/svg" width={24} height={24} viewBox="0 0 24 24">
                      <path fill="currentColor" d="M22 12c0 5.523-4.477 10-10 10S2 17.523 2 12S6.477 2 12 2s10 4.477 10 10" opacity={0.5}></path>
                      <path fill="currentColor" d="M12.75 9a.75.75 0 0 0-1.5 0v2.25H9a.75.75 0 0 0 0 1.5h2.25V15a.75.75 0 0 0 1.5 0v-2.25H15a.75.75 0 0 0 0-1.5h-2.25z"></path>
                    </svg>
                  }
                  onClick={() => append(createEmptyVariant(variantAttributes))}
                >
                  افزودن واریانت جدید
                </Button>
              </Stack>
            </Stack>
            <AIProductChatDialog
              schema={productSchema}
              createEmptyVariant={() => append(createEmptyVariant(variantAttributes))}
              categories={categories}
              productTypes={productTypes}
              title='ذخیره محصول با هوش مصنوعی'
              open={llmProductDialog}
              onClose={() => setLlmProductDialog(false)}
              onTypeUpdate={async obj => {
                try {
                  const url = `/api/catalog/product-types/${methods.watch("productTypeId")}`;
                  const method = 'PATCH';

                  const response = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify(obj),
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
                    setLlmProductDialog(true);
                    return;
                  }

                  toast.success('نوع محصول با موفقیت به‌روزرسانی شد.');
                  await mutate('/api/catalog/product-types')
                } catch (err) {
                  const message = err instanceof Error ? err.message : 'خطایی رخ داد';
                  toast.error(message);
                }
              }}
              formError={formError}
              append={append}
              remove={remove}
            />
          </Form>
        </Stack>

        <OfferBulkDialog
          open={offerDialogOpen}
          variants={dialogVariants}
          onClose={() => setOfferDialogOpen(false)}
          onApply={handleBulkOfferApply}
        />

        <Button
          size='large'
          variant='contained'
          onClick={() => setLlmProductDialog(true)}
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

      </Box>
    </Container>
  );
}

export default function ProductSave() {
  const searchParams = useSearchParams();
  const productId = (searchParams?.get('id') ?? '').trim();
  const hasProductId = productId.length > 0;

  const {
    data: productTypesData,
    error: productTypesError,
    isLoading: productTypesLoading,
  } = useSWR<ProductTypesApiResponse>('/api/catalog/product-types', (url) => fetcher<ProductTypesApiResponse>(url), {
    revalidateOnFocus: false,
    keepPreviousData: true,
    revalidateIfStale: true
  });

  const {
    data: categoriesData,
    error: categoriesError,
    isLoading: categoriesLoading,
  } = useSWR<CategoriesApiResponse>('/api/catalog/categories', (url) => fetcher<CategoriesApiResponse>(url), {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });

  const {
    data: productData,
    error: productError,
    isLoading: productLoading,
  } = useSWR<ProductApiResponse>(hasProductId ? `/api/catalog/products/${productId}` : null, (url) => fetcher<ProductApiResponse>(url), {
    revalidateOnFocus: false,
  });

  const productTypes = useMemo(() => {
    if (!productTypesData?.productTypes) {
      return [] as ProductTypeOption[];
    }
    return productTypesData.productTypes
      .map((item) => normalizeProductTypeResponse(item))
      .filter((item) => item.id.length > 0);
  }, [productTypesData]);

  const categories = useMemo(() => {
    if (!categoriesData?.categories) {
      return [] as CategoryOption[];
    }
    return categoriesData.categories
      .map((category) => {
        const id = typeof category.id === 'string'
          ? category.id
          : typeof category._id === 'string'
            ? category._id
            : '';
        const name = typeof category.name === 'string' ? category.name : '';
        const path = typeof category.path === 'string' ? category.path : name;
        return { id, name, path } satisfies CategoryOption;
      })
      .filter((category) => category.id.length > 0);
  }, [categoriesData]);

  const defaultProduct = useMemo(() => {
    return normalizeProductResponse(productData?.product ?? null);
  }, [productData]);

  const loading = productTypesLoading || categoriesLoading || (hasProductId && productLoading);

  const errorMessage = (productTypesError || categoriesError || productError)?.message;

  if (loading) {
    return (
      <Splash />
    );
  }

  if (errorMessage) {
    return (
      <Box sx={{ py: 4 }}>
        <Alert severity="error">{errorMessage}</Alert>
      </Box>
    );
  }

  if (productTypes.length === 0) {
    return (
      <Box sx={{ py: 4 }}>
        <Alert severity="warning">برای ایجاد محصول نیاز است ابتدا نوع محصول تعریف کنید.</Alert>
      </Box>
    );
  }

  return <ProductSaveForm defaultValues={defaultProduct} productTypes={productTypes} categories={categories} />;
}
