'use server';

import { cookies } from 'next/headers';
import { z } from 'zod';

import { AUTH_COOKIE_NAME, verifyJwt } from '@/lib/auth';
import { connectMongoose } from '@/lib/mongoose';
import { previewInvoice, createInvoice, type InvoicePricingInput } from '@/orders/services/invoiceService';
import { createPaymentForInvoice } from '@/payments/paymentService';

const cartLineSchema = z.object({
  productId: z.string().min(1),
  productSlug: z.string().optional(),
  title: z.string(),
  variantId: z.string().min(1),
  sku: z.string().min(1),
  priceModel: z.enum(['fixed', 'per_unit']),
  unitOfMeasure: z.string().optional(),
  qty: z.number().optional(),
  requestedQty: z.number().optional(),
  requestedUnit: z.string().optional(),
  unitPriceBase: z.number().nonnegative(),
  variantOfferAmount: z.number().optional(),
  mediaThumbId: z.string().optional(),
  attributesSummary: z.string().optional(),
  weightGramsPerUnit: z.number().optional(),
});

const cartAddressSchema = z.object({
  fname: z.string().optional(),
  lname: z.string().optional(),
  phone: z.string().optional(),
  state: z.string().optional(),
  city: z.string().optional(),
  address: z.string().optional(),
  postalCode: z.string().optional(),
});

const shippingPaymentSchema = z.enum(['online', 'on_delivery']);

const cartStateSchema = z.object({
  lines: z.array(cartLineSchema),
  offerCode: z.string().nullable().optional(),
  transportId: z.string().nullable().optional(),
  address: cartAddressSchema.nullable().optional(),
  shippingPaymentMethod: shippingPaymentSchema.default('online'),
});

type CartStateInput = z.infer<typeof cartStateSchema>;

type Estimate = {
  subtotal: number;
  discount: number;
};

type PricingTotals = {
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
};

type PriceCartSuccess = {
  status: 'success';
  estimate: Estimate;
  totals: PricingTotals;
  offer?: {
    code: string;
    discount: number;
  };
  shipping: {
    transportId: string;
    transportName: string;
    price: number;
    chargedPrice: number;
    deferredPrice: number;
    paymentMethod: z.infer<typeof shippingPaymentSchema>;
    rowLabel?: string;
  };
};

export type PriceCartResult =
  | { status: 'empty'; estimate: Estimate }
  | { status: 'incomplete'; estimate: Estimate; message?: string }
  | PriceCartSuccess
  | { status: 'error'; estimate: Estimate; message: string };

export type CheckoutResult =
  | { ok: true; redirectTo: string }
  | { ok: false; error: string };

function computeEstimate(lines: CartStateInput['lines']): Estimate {
  return lines.reduce(
    (acc, line) => {
      const quantity =
        line.priceModel === 'per_unit'
          ? Math.max(0, line.requestedQty ?? 0)
          : Math.max(0, Math.floor(line.qty ?? 0));
      const base = (line.unitPriceBase ?? 0) * quantity;
      const discount = (line.variantOfferAmount ?? 0) * quantity;
      acc.subtotal += base - discount;
      acc.discount += discount;
      return acc;
    },
    { subtotal: 0, discount: 0 },
  );
}

function normalizeLines(lines: CartStateInput['lines']) {
  return lines
    .map((line) => {
      if (line.priceModel === 'per_unit') {
        const qty = line.requestedQty ?? 0;
        if (qty <= 0) return null;
        return {
          productId: line.productId,
          variantId: line.variantId,
          requestedQty: qty,
          requestedUnit: line.requestedUnit ?? line.unitOfMeasure,
        };
      }
      const qty = Math.floor(line.qty ?? 0);
      if (qty <= 0) return null;
      return {
        productId: line.productId,
        variantId: line.variantId,
        qty,
      };
    })
    .filter(Boolean) as Array<{ productId: string; variantId: string; qty?: number; requestedQty?: number; requestedUnit?: string }>;
}

function isAddressComplete(address: CartStateInput['address']): address is {
  fname: string;
  lname: string;
  phone: string;
  state?: string;
  city?: string;
  address?: string;
  postalCode?: string;
} {
  if (!address) return false;
  const { fname, lname, phone } = address;
  return Boolean(fname && fname.trim() && lname && lname.trim() && phone && phone.trim());
}

function normalizeAddress(address: CartStateInput['address']) {
  if (!address) return undefined;
  const { fname, lname, phone, state, city, address: addr, postalCode } = address;
  return {
    fname: fname?.trim() ?? '',
    lname: lname?.trim() ?? '',
    phone: phone?.trim() ?? '',
    state: state?.trim() || undefined,
    city: city?.trim() || undefined,
    address: addr?.trim() || undefined,
    postalCode: postalCode?.trim() || undefined,
  };
}

async function getAuthUserId(): Promise<string | null> {
  const token = (await cookies()).get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const payload = verifyJwt(token);
    return payload.sub;
  } catch {
    return null;
  }
}

async function requireAuthUserId(): Promise<string> {
  const userId = await getAuthUserId();
  if (!userId) {
    throw new Error('auth_required');
  }
  return userId;
}

export async function priceCartAction(rawState: CartStateInput): Promise<PriceCartResult> {
  const parsed = cartStateSchema.parse(rawState);

  const estimate = computeEstimate(parsed.lines);

  if (parsed.lines.length === 0) {
    return { status: 'empty', estimate };
  }

  const normalizedLines = normalizeLines(parsed.lines);
  if (normalizedLines.length === 0) {
    return { status: 'empty', estimate };
  }

  const addressComplete = isAddressComplete(parsed.address);
  if (!parsed.transportId || !addressComplete) {
    return {
      status: 'incomplete',
      estimate,
      message: 'برای محاسبه هزینه ارسال، روش ارسال و آدرس را تکمیل کنید.',
    };
  }

  const userId = await getAuthUserId();
  if (!userId) {
    return {
      status: 'error',
      estimate,
      message: 'برای ادامه، لطفاً وارد حساب کاربری شوید.',
    };
  }

  const invoiceInput: InvoicePricingInput = {
    userId,
    lines: normalizedLines,
    transportId: parsed.transportId,
    address: normalizeAddress(parsed.address)!,
    offerCode: parsed.offerCode?.trim() ? parsed.offerCode.trim().toUpperCase() : undefined,
    shippingPaymentMethod: parsed.shippingPaymentMethod,
  };

  try {
    await connectMongoose();
    const pricing = await previewInvoice(invoiceInput);
    return {
      status: 'success',
      estimate,
      totals: {
        subtotal: pricing.subtotal,
        discountTotal: pricing.discountTotal,
        shippingTotal: pricing.shippingTotal,
        grandTotal: pricing.grandTotal,
      },
      offer: pricing.offer
        ? {
          code: pricing.offer.code,
          discount: pricing.offer.discount,
        }
        : undefined,
      shipping: {
        transportId: pricing.shipping.transportId.toString(),
        transportName: pricing.shipping.transportName,
        price: pricing.shipping.price,
        chargedPrice: pricing.shipping.chargedPrice,
        deferredPrice: pricing.shipping.deferredPrice,
        paymentMethod: pricing.shipping.paymentMethod,
        rowLabel: pricing.shipping.rowLabel,
      },
    } satisfies PriceCartSuccess;
  } catch (error) {
    console.error('priceCartAction failed', error);
    const message = error instanceof Error ? error.message : 'خطا در محاسبه مبلغ سفارش';
    return {
      status: 'error',
      estimate,
      message,
    };
  }
}

export async function checkoutAndPayAction(rawState: CartStateInput): Promise<CheckoutResult> {
  const parsed = cartStateSchema.parse(rawState);

  if (parsed.lines.length === 0) {
    return { ok: false, error: 'سبد خرید شما خالی است.' };
  }

  const normalizedLines = normalizeLines(parsed.lines);
  if (normalizedLines.length === 0) {
    return { ok: false, error: 'تعداد اقلام سبد خرید نامعتبر است.' };
  }

  if (!parsed.transportId) {
    return { ok: false, error: 'لطفاً روش ارسال را انتخاب کنید.' };
  }

  if (!isAddressComplete(parsed.address)) {
    return { ok: false, error: 'لطفاً اطلاعات آدرس را تکمیل کنید.' };
  }

  let userId: string;
  try {
    userId = await requireAuthUserId();
  } catch {
    return { ok: false, error: 'برای ثبت سفارش ابتدا وارد حساب کاربری شوید.' };
  }

  const invoiceInput: InvoicePricingInput = {
    userId,
    lines: normalizedLines,
    transportId: parsed.transportId,
    address: normalizeAddress(parsed.address)!,
    offerCode: parsed.offerCode?.trim() ? parsed.offerCode.trim().toUpperCase() : undefined,
    shippingPaymentMethod: parsed.shippingPaymentMethod,
  };

  try {
    await connectMongoose();
    const pricing = await previewInvoice(invoiceInput);
    if (pricing.grandTotal <= 0) {
      return { ok: false, error: 'مبلغ سفارش نامعتبر است.' };
    }

    const invoice = await createInvoice(invoiceInput);
    const payment = await createPaymentForInvoice({
      invoiceId: invoice._id.toString(),
      userId,
      amount: invoice.grandTotal,
      description: `پرداخت سفارش ${invoice.number ?? invoice._id.toString()}`,
      mobile: invoice.addressSnapshot?.phone,
    });

    return { ok: true, redirectTo: payment.gatewayUrl };
  } catch (error) {
    console.error('checkoutAndPayAction failed', error);
    const message = error instanceof Error ? error.message : 'خطا در ثبت سفارش و پرداخت';
    return { ok: false, error: message };
  }
}
