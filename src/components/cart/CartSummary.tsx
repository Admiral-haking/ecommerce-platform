'use client';

import { ReactNode, useEffect, useMemo, useState, useTransition } from 'react';
import { Box, Button, CircularProgress, Divider, Stack, Typography } from '@mui/material';

import { priceCartAction, checkoutAndPayAction, type PriceCartResult } from '@/app/cart/actions';
import { useTransportOptions } from './useTransportOptions';

import { useCart } from './useCart';

const formatToman = (value: number) =>
  `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(Math.max(0, Math.floor(value)))} تومان`;

const computeLocalEstimate = (lines: ReturnType<typeof useCart>['lines']) => {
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
};

const cloneState = <T,>(value: T): T => {
  const structured = (globalThis as unknown as { structuredClone?: <V>(value: V) => V }).structuredClone;
  if (typeof structured === 'function') {
    return structured(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
};

export default function CartSummary({ show, action }: { show: boolean, action: ReactNode }) {
  const { lines, state } = useCart();
  useTransportOptions();

  const initialEstimate = useMemo(() => computeLocalEstimate(lines), [lines]);
  const [pricingResult, setPricingResult] = useState<PriceCartResult>({ status: 'empty', estimate: initialEstimate });
  const [pricingMessage, setPricingMessage] = useState<string | null>(null);
  const [isPricingPending, startPricingTransition] = useTransition();
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isCheckoutPending, startCheckoutTransition] = useTransition();

  useEffect(() => {
    setPricingResult((prev) => ({ ...prev, estimate: computeLocalEstimate(lines) }));

    const snapshot = cloneState({
      ...state,
      lines,
    });

    const timer = setTimeout(() => {
      startPricingTransition(() => {
        priceCartAction(snapshot)
          .then((result) => {
            setPricingResult(result);
            if (result.status === 'error' || result.status === 'incomplete') {
              setPricingMessage(result.message ?? null);
            } else {
              setPricingMessage(null);
            }
          })
          .catch((error) => {
            console.error('priceCartAction failed', error);
            setPricingResult({
              status: 'error',
              estimate: computeLocalEstimate(lines),
              message: 'خطا در محاسبه مبلغ سفارش',
            });
            setPricingMessage('خطا در محاسبه مبلغ سفارش');
          });
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [lines, state]);

  const totals = useMemo(() => {
    const estimate = pricingResult.estimate ?? computeLocalEstimate(lines);
    if (pricingResult.status === 'success') {
      return {
        subtotal: pricingResult.totals.subtotal,
        discountTotal: pricingResult.totals.discountTotal,
        shippingTotal: pricingResult.totals.shippingTotal,
        grandTotal: pricingResult.totals.grandTotal,
      };
    }
    return {
      subtotal: estimate.subtotal,
      discountTotal: estimate.discount,
      shippingTotal: 0,
      grandTotal: estimate.subtotal,
    };
  }, [pricingResult, lines]);

  const handleCheckout = () => {
    setCheckoutError(null);
    const snapshot = cloneState({
      ...state,
      lines,
    });

    startCheckoutTransition(() => {
      checkoutAndPayAction(snapshot)
        .then((result) => {
          if (result.ok) {
            window.location.href = result.redirectTo;
          } else {
            setCheckoutError(result.error);
          }
        })
        .catch((error) => {
          console.error('checkoutAndPayAction failed', error);
          setCheckoutError('خطا در اتصال به درگاه پرداخت');
        });
    });
  };

  const hasLines = lines.length > 0;
  const pricingReady = pricingResult.status === 'success';
  const checkoutDisabled = !hasLines || !pricingReady || isCheckoutPending;
  const shippingInfo = pricingReady ? pricingResult.shipping : null;
  const shippingDisplay = pricingReady
    ? shippingInfo
      ? shippingInfo.paymentMethod === 'on_delivery'
        ? `${formatToman(shippingInfo.deferredPrice)} (پرداخت در محل)`
        : formatToman(shippingInfo.chargedPrice)
      : formatToman(totals.shippingTotal)
    : 'پس از انتخاب روش';

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h6" gutterBottom fontWeight={600}>
        جمع سفارش
      </Typography>

      <Stack spacing={1.5}>
        <Line label="جمع جزء" value={formatToman(totals.subtotal + totals.discountTotal)} />
        <Line
          label="تخفیف"
          value={totals.discountTotal > 0 ? `-${formatToman(totals.discountTotal)}` : formatToman(0)}
        />
        <Line label="هزینه حمل" value={shippingDisplay} />
      </Stack>
      {pricingReady && shippingInfo?.paymentMethod === 'on_delivery' ? (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
          هزینه ارسال از مبلغ قابل پرداخت حذف شده و هنگام تحویل مرسوله تسویه می‌شود.
        </Typography>
      ) : null}

      <Divider sx={{ my: 2 }} />

      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="subtitle1" fontWeight={700}>
          قابل پرداخت
        </Typography>
        <Typography variant="h6" fontWeight={700}>
          {formatToman(totals.grandTotal)}
        </Typography>
      </Stack>

      <Stack direction="row" alignItems="center" sx={{ my: 2 }} gap={1}>
        {action}
        {
          show && <Button
            variant="contained"
            color="primary"
            onClick={handleCheckout}
            disabled={checkoutDisabled}
            sx={{ flex: '1 1 auto' }}
            endIcon={isCheckoutPending ? <CircularProgress color="inherit" size={18} /> : null}
          >
            ادامه به پرداخت
          </Button>
        }
      </Stack>

      {pricingMessage ? (
        <Typography variant="caption" color="warning.main" display="block" sx={{ mt: 1 }}>
          {pricingMessage}
        </Typography>
      ) : null}

      {pricingResult.status === 'error' && !pricingMessage ? (
        <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>
          {pricingResult.message}
        </Typography>
      ) : null}

      {checkoutError ? (
        <Typography variant="caption" color="error.main" display="block" sx={{ mt: 1 }}>
          {checkoutError}
        </Typography>
      ) : null}

      {state.offerCode ? (
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
          کد تخفیف فعال: {state.offerCode}
        </Typography>
      ) : null}

      {isPricingPending ? (
        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
          در حال محاسبه مبلغ سفارش...
        </Typography>
      ) : null}
    </Box>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="center">
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" fontWeight={600}>
        {value}
      </Typography>
    </Stack>
  );
}
