'use client';

import { useMemo, type ReactNode } from 'react';
import useSWR from 'swr';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  Divider,
  Grid,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ShoppingBagRoundedIcon from '@mui/icons-material/ShoppingBagRounded';
import CreditScoreRoundedIcon from '@mui/icons-material/CreditScoreRounded';
import PendingActionsRoundedIcon from '@mui/icons-material/PendingActionsRounded';
import SavingsRoundedIcon from '@mui/icons-material/SavingsRounded';
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded';

import { useAuth } from '@/auth';
import { useCart } from '@/components/cart/useCart';

type InvoiceStatus = 'draft' | 'pending' | 'paid' | 'canceled' | 'refunded';

interface InvoiceLine {
  productId: string | { $oid?: string };
  variantId: string | { $oid?: string };
  title: string;
  variantSummary?: string;
  priceModel: 'fixed' | 'per_unit';
  unitOfMeasure?: 'unit' | 'pair' | 'kg' | 'g' | 'lb' | 'oz' | 'l' | 'ml';
  qty?: number;
  requestedQty?: number;
  requestedUnit?: string;
  unitPriceBase: number;
  variantOfferAmount?: number;
  unitPriceEffective: number;
  lineTotal: number;
}

interface Invoice {
  _id: string;
  number: string;
  status: InvoiceStatus;
  lines: InvoiceLine[];
  createdAt?: string;
  updatedAt?: string;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  grandTotal: number;
  shippingPrice: number;
  transportName: string;
  appliedOfferCode?: string | null;
  addressSnapshot?: {
    fname?: string;
    lname?: string;
    state?: string;
    city?: string;
    address?: string;
    postalCode?: string;
  };
}

const tomanFormatter = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 });
const dateTimeFormatter = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const statusMeta: Record<
  InvoiceStatus,
  { label: string; helper: string; palette: 'warning' | 'success' | 'error' | 'info'; progress: number }
> = {
  draft: {
    label: 'پیش‌نویس',
    helper: 'این سفارش هنوز نهایی نشده است.',
    palette: 'info',
    progress: 15,
  },
  pending: {
    label: 'در انتظار پرداخت',
    helper: 'لطفاً پرداخت را تکمیل کنید تا سفارش نهایی شود.',
    palette: 'warning',
    progress: 40,
  },
  paid: {
    label: 'پرداخت شده',
    helper: 'سفارش شما در صف آماده‌سازی و ارسال قرار دارد.',
    palette: 'success',
    progress: 100,
  },
  canceled: {
    label: 'لغو شده',
    helper: 'این سفارش لغو شده است.',
    palette: 'error',
    progress: 100,
  },
  refunded: {
    label: 'مرجوع شده',
    helper: 'وجه سفارش به شما بازگردانده می‌شود.',
    palette: 'info',
    progress: 100,
  },
};

function formatPrice(value: number | undefined | null): string {
  const normalized = Math.max(0, Math.round(value ?? 0));
  return `${tomanFormatter.format(normalized)} تومان`;
}

function formatDateTime(value?: string): string {
  if (!value) {
    return 'زمان نامشخص';
  }
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) {
    return 'زمان نامشخص';
  }
  return dateTimeFormatter.format(date);
}

function convertQuantity(value: number, fromUnit?: InvoiceLine['unitOfMeasure'], toUnit?: InvoiceLine['unitOfMeasure']) {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }

  if (!fromUnit || !toUnit || fromUnit === toUnit) {
    return value;
  }

  const isWeightUnit = (unit: InvoiceLine['unitOfMeasure'] | undefined) => unit === 'g' || unit === 'kg';
  const isVolumeUnit = (unit: InvoiceLine['unitOfMeasure'] | undefined) => unit === 'ml' || unit === 'l';

  if (isWeightUnit(fromUnit) && isWeightUnit(toUnit)) {
    if (fromUnit === 'kg' && toUnit === 'g') {
      return value * 1000;
    }
    if (fromUnit === 'g' && toUnit === 'kg') {
      return value / 1000;
    }
  }

  if (isVolumeUnit(fromUnit) && isVolumeUnit(toUnit)) {
    if (fromUnit === 'l' && toUnit === 'ml') {
      return value * 1000;
    }
    if (fromUnit === 'ml' && toUnit === 'l') {
      return value / 1000;
    }
  }

  return value;
}

function computeLineBaseUnits(line: InvoiceLine): number {
  if (line.priceModel === 'fixed') {
    return Math.max(0, line.qty ?? 0);
  }

  if (!line.requestedQty) {
    return 0;
  }

  const fromUnit = line.requestedUnit ?? line.unitOfMeasure;
  return convertQuantity(line.requestedQty, fromUnit as any, line.unitOfMeasure);
}

function computeLineOfferSavings(line: InvoiceLine): number {
  const baseUnits = computeLineBaseUnits(line);
  if (!baseUnits || !Number.isFinite(baseUnits)) {
    return 0;
  }

  const unitPriceBase = line.unitPriceBase ?? line.unitPriceEffective;
  if (!Number.isFinite(unitPriceBase)) {
    return 0;
  }

  const baseTotal = Math.round(unitPriceBase * baseUnits);
  const effectiveTotal = line.lineTotal;
  const savings = baseTotal - effectiveTotal;
  return savings > 0 ? savings : 0;
}

const fetcher = async (url: string): Promise<Invoice[]> => {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) {
    const message = (await response.text().catch(() => '')) || response.statusText;
    throw new Error(message || 'Failed to load orders');
  }
  const json = (await response.json()) as { data?: Invoice[] };
  return (json.data ?? []).map((invoice) => ({
    ...invoice,
    _id: typeof invoice._id === 'string' ? invoice._id : (invoice._id as unknown as { $oid?: string })?.$oid ?? '',
    createdAt: invoice.createdAt ?? (invoice as { createdAt?: string }).createdAt,
    updatedAt: invoice.updatedAt ?? (invoice as { updatedAt?: string }).updatedAt,
  }));
};

interface SummaryCardProps {
  icon: ReactNode;
  color: 'primary' | 'success' | 'warning' | 'info' | 'error';
  title: string;
  value: string;
  helper?: string;
}

function SummaryCard({ icon, color, title, value, helper }: SummaryCardProps) {
  return (
    <Paper
      elevation={0}
      sx={(theme) => ({
        position: 'relative',
        p: 2.5,
        borderRadius: 3,
        border: `1px solid ${alpha(theme.palette[color].main, 0.12)}`,
        background: `linear-gradient(160deg, ${alpha(theme.palette[color].main, 0.08)} 0%, ${alpha(
          theme.palette.background.paper,
          0.96,
        )} 100%)`,
        overflow: 'hidden',
      })}
    >
      <Box
        sx={(theme) => ({
          position: 'absolute',
          inset: 'auto -40% 20% auto',
          width: 160,
          height: 160,
          borderRadius: '50%',
          background: `radial-gradient(circle at center, ${alpha(theme.palette[color].main, 0.18)} 0%, transparent 70%)`,
        })}
      />
      <Stack direction="row" spacing={2} alignItems="center">
        <Box
          sx={(theme) => ({
            width: 48,
            height: 48,
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: alpha(theme.palette[color].main, 0.12),
            color: theme.palette[color].main,
            flexShrink: 0,
          })}
        >
          {icon}
        </Box>
        <Stack spacing={0.5}>
          <Typography variant="subtitle2" color="text.secondary">
            {title}
          </Typography>
          <Typography variant="h5" fontWeight={700}>
            {value}
          </Typography>
          {helper ? (
            <Typography variant="caption" color="text.secondary">
              {helper}
            </Typography>
          ) : null}
        </Stack>
      </Stack>
    </Paper>
  );
}

function LoadingState() {
  return (
    <Stack spacing={3}>
      {[0, 1].map((index) => (
        <Paper key={index} sx={{ p: 3, borderRadius: 3 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Skeleton variant="text" width={160} height={28} />
            <Skeleton variant="rounded" width={96} height={28} />
          </Stack>
          <Skeleton variant="text" width="40%" height={18} sx={{ mt: 1 }} />
          <Skeleton variant="rectangular" height={12} sx={{ mt: 2, borderRadius: 999 }} />
          <Skeleton variant="text" width="60%" height={18} sx={{ mt: 2 }} />
          <Skeleton variant="rectangular" height={72} sx={{ mt: 2, borderRadius: 2 }} />
        </Paper>
      ))}
    </Stack>
  );
}

function EmptyState() {
  return (
    <Paper
      elevation={0}
      sx={(theme) => ({
        p: { xs: 4, md: 6 },
        textAlign: 'center',
        borderRadius: 4,
        border: `1px dashed ${alpha(theme.palette.primary.main, 0.24)}`,
        background: `linear-gradient(180deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, transparent 100%)`,
      })}
    >
      <Box
        sx={(theme) => ({
          width: 72,
          height: 72,
          borderRadius: '50%',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mb: 3,
          backgroundColor: alpha(theme.palette.primary.main, 0.12),
          color: theme.palette.primary.main,
        })}
      >
        <LocalShippingRoundedIcon fontSize="large" />
      </Box>
      <Typography variant="h5" fontWeight={700} gutterBottom>
        هنوز سفارشی ثبت نشده است
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420, mx: 'auto', mb: 3 }}>
        از فروشگاه ما بازدید کنید، محصول دلخواهتان را انتخاب کنید و اولین سفارش خود را ثبت نمایید. ارسال سریع و
        پشتیبانی همیشگی همراه شماست.
      </Typography>
      <Button
        component={Link}
        href="/store"
        variant="contained"
        size="large"
        sx={{ px: 5, borderRadius: 999 }}
      >
        شروع خرید
      </Button>
    </Paper>
  );
}

export default function OrdersView() {
  const { user, status, isLoading: authLoading } = useAuth();

  const { itemsCount } = useCart()

  const userId = user?._id ?? user?.id;
  const {
    data: orders,
    error,
    isLoading: ordersLoading,
  } = useSWR<Invoice[]>(userId ? `/api/invoices?userId=${userId}&limit=50` : null, fetcher, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  });

  const sortedOrders = useMemo(() => {
    if (!orders) {
      return [];
    }
    return [...orders].sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime;
    });
  }, [orders]);

  const summary = useMemo(() => {
    const source = sortedOrders;
    const totals = {
      all: source.length,
      paid: 0,
      pending: 0,
      refunded: 0,
      canceled: 0,
      saved: 0,
      spent: 0,
    };
    source.forEach((order) => {
      if (order.status === 'paid') {
        totals.paid += 1;
        totals.spent += order.grandTotal ?? 0;
      }
      if (order.status === 'pending') {
        totals.pending += 1;
      }
      if (order.status === 'refunded') {
        totals.refunded += 1;
      }
      if (order.status === 'canceled') {
        totals.canceled += 1;
      }
      const couponSavings = order.discountTotal ?? 0;
      const variantSavings = (order.lines ?? []).reduce((acc, line) => acc + computeLineOfferSavings(line), 0);
      totals.saved += couponSavings + variantSavings;
    });
    return totals;
  }, [sortedOrders]);

  const isAuthenticating = authLoading || status === 'idle' || status === 'loading';

  const friendlyName = useMemo(() => {
    const name = [user?.fname, user?.lname].filter(Boolean).join(' ');
    if (name.trim().length > 0) {
      return name.trim();
    }
    if (user?.phone) {
      return `کاربر ${user.phone.slice(-4)}`;
    }
    return 'مهمان عزیز';
  }, [user?.fname, user?.lname, user?.phone]);

  if (!isAuthenticating && status === 'unauthenticated') {
    return (
      <Container maxWidth="md" sx={{ py: { xs: 6, md: 10 } }}>
        <Paper
          elevation={0}
          sx={(theme) => ({
            p: { xs: 4, md: 6 },
            borderRadius: 4,
            textAlign: 'center',
            border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
            background: `linear-gradient(140deg, ${alpha(theme.palette.primary.main, 0.08)} 0%, ${alpha(
              theme.palette.background.paper,
              0.96,
            )} 100%)`,
          })}
        >
          <Typography variant="h4" fontWeight={800} gutterBottom>
            برای مشاهده سفارش‌ها وارد حساب کاربری شوید
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            وضعیت سفارش‌ها، رسید پرداخت و جزئیات ارسال فقط برای کاربران وارد شده قابل مشاهده است.
          </Typography>
          <Button component={Link} href="/auth" variant="contained" size="large" sx={{ px: 6, borderRadius: 999 }}>
            ورود به حساب کاربری
          </Button>
        </Paper>
      </Container>
    );
  }

  return (
    <Box sx={{ py: { xs: 6, md: 10 } }}>
      <Container maxWidth="lg">
        <Paper
          elevation={0}
          sx={(theme) => ({
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 4,
            px: { xs: 3, md: 6 },
            py: { xs: 4, md: 6 },
            mb: { xs: 4, md: 6 },
            border: `1px solid ${alpha(theme.palette.primary.main, 0.16)}`,
            background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.12)} 0%, ${alpha(
              theme.palette.background.paper,
              0.92,
            )} 100%)`,
            color: theme.palette.getContrastText(theme.palette.background.paper),
          })}
        >
          <Box
            sx={(theme) => ({
              position: 'absolute',
              inset: '-10% auto auto -15%',
              width: 280,
              height: 280,
              borderRadius: '50%',
              background: `radial-gradient(circle at center, ${alpha(theme.palette.primary.main, 0.2)} 0%, transparent 70%)`,
            })}
          />
          <Box
            sx={(theme) => ({
              position: 'absolute',
              inset: 'auto -20% -40% auto',
              width: 320,
              height: 320,
              borderRadius: '50%',
              background: `radial-gradient(circle at center, ${alpha(theme.palette.primary.main, 0.12)} 0%, transparent 70%)`,
            })}
          />
          <Stack spacing={2} sx={{ position: 'relative' }}>
            <Chip
              label="تاریخچه خرید"
              size="small"
              sx={(theme) => ({
                alignSelf: 'flex-start',
                bgcolor: alpha(theme.palette.background.paper, 0.16),
                color: theme.palette.primary.contrastText,
                backdropFilter: 'blur(8px)',
              })}
            />
            <Typography variant="h3" fontWeight={800}>
              خوش آمدی، {friendlyName}!
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 560 }}>
              در اینجا می‌توانید وضعیت سفارش‌های خود را دنبال کنید، رسید پرداخت را بررسی کنید و روند آماده‌سازی و ارسال
              را ببینید. هر زمان که نیاز داشتید، از همین صفحه به پشتیبانی دسترسی خواهید داشت.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="flex-start">
              <Button component={Link} href="/store" variant="contained" color="primary">
                ادامه خرید
              </Button>
              {
                !!itemsCount && <Button component={Link} href="/cart" variant="outlined" color="primary">
                  تکمیل سفارش قبلی
                </Button>
              }
            </Stack>
          </Stack>
        </Paper>

        <Grid container spacing={2} sx={{ mb: { xs: 4, md: 6 } }}>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <SummaryCard
              icon={<ShoppingBagRoundedIcon fontSize="medium" />}
              color="primary"
              title="تمام سفارش‌ها"
              value={`${summary.all} سفارش`}
              helper="تاریخچه کامل خرید شما"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <SummaryCard
              icon={<CreditScoreRoundedIcon fontSize="medium" />}
              color="success"
              title="پرداخت شده"
              value={`${summary.paid} سفارش`}
              helper={`مجموع خرید: ${formatPrice(summary.spent)}`}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <SummaryCard
              icon={<PendingActionsRoundedIcon fontSize="medium" />}
              color="warning"
              title="در انتظار اقدام"
              value={`${summary.pending} سفارش`}
              helper="تکمیل پرداخت یا تایید نهایی"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
            <SummaryCard
              icon={<SavingsRoundedIcon fontSize="medium" />}
              color="info"
              title="میزان صرفه‌جویی"
              value={formatPrice(summary.saved)}
              helper="تخفیف‌های دریافت‌شده"
            />
          </Grid>
        </Grid>

        {error ? (
          <Alert severity="error" sx={{ borderRadius: 3, mb: 4 }}>
            در بارگذاری سفارش‌ها مشکلی پیش آمده است. لطفاً دوباره تلاش کنید.
          </Alert>
        ) : null}

        {ordersLoading || isAuthenticating ? (
          <LoadingState />
        ) : sortedOrders.length === 0 ? (
          <EmptyState />
        ) : (
          <Stack spacing={3.5}>
            {sortedOrders.map((order) => {
              const meta = statusMeta[order.status] ?? statusMeta.pending;
              const createdAt = formatDateTime(order.createdAt);
              const shippingLocation = [order.addressSnapshot?.state, order.addressSnapshot?.city]
                .filter(Boolean)
                .join('، ');

              return (
                <Paper
                  key={order._id || order.number}
                  elevation={0}
                  sx={(theme) => ({
                    position: 'relative',
                    p: { xs: 3, md: 4 },
                    borderRadius: 4,
                    border: `1px solid ${alpha(theme.palette[meta.palette].main, 0.2)}`,
                    background: `linear-gradient(155deg, ${alpha(
                      theme.palette[meta.palette].main,
                      0.08,
                    )} 0%, ${alpha(theme.palette.background.paper, 0.96)} 100%)`,
                    overflow: 'hidden',
                  })}
                >
                  <Box
                    sx={(theme) => ({
                      position: 'absolute',
                      inset: 'auto -10% 15% auto',
                      width: 200,
                      height: 200,
                      borderRadius: '50%',
                      background: `radial-gradient(circle at center, ${alpha(
                        theme.palette[meta.palette].main,
                        0.18,
                      )} 0%, transparent 70%)`,
                    })}
                  />
                  <Stack spacing={2.5} sx={{ position: 'relative' }}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between">
                      <Stack spacing={0.5}>
                        <Typography variant="subtitle2" color="text.secondary">
                          شماره سفارش
                        </Typography>
                        <Typography variant="h5" fontWeight={700}>
                          {order.number}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {createdAt}
                        </Typography>
                      </Stack>
                      <Stack spacing={1} alignItems={{ xs: 'flex-start', sm: 'flex-end' }}>
                        <Chip
                          label={meta.label}
                          size="small"
                          sx={(theme) => ({
                            px: 1.5,
                            height: 28,
                            fontWeight: 600,
                            backgroundColor: alpha(theme.palette[meta.palette].main, 0.12),
                            color: theme.palette[meta.palette].main,
                          })}
                        />
                        <Typography variant="body2" color="text.secondary">
                          {meta.helper}
                        </Typography>
                      </Stack>
                    </Stack>

                    <LinearProgress
                      variant="determinate"
                      value={meta.progress}
                      sx={(theme) => ({
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: alpha(theme.palette[meta.palette].main, 0.12),
                        '& .MuiLinearProgress-bar': {
                          borderRadius: 999,
                          backgroundColor: theme.palette[meta.palette].main,
                        },
                      })}
                    />

                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between">
                      <Typography variant="body2" color="text.secondary">
                        روش ارسال: <strong>{order.transportName}</strong>
                        {shippingLocation ? ` • مقصد: ${shippingLocation}` : ''}
                      </Typography>
                      {order.appliedOfferCode ? (
                        <Chip
                          label={`کد تخفیف: ${order.appliedOfferCode}`}
                          size="small"
                          sx={(theme) => ({
                            backgroundColor: alpha(theme.palette.info.main, 0.12),
                            color: theme.palette.info.main,
                          })}
                        />
                      ) : null}
                    </Stack>

                    <Stack
                      spacing={1.5}
                      divider={<Divider flexItem sx={{ borderStyle: 'dashed', opacity: 0.6 }} />}
                    >
                      {order.lines.map((line, index) => (
                        <Stack
                          key={`${line.productId}-${line.variantId}-${index}`}
                          direction={{ xs: 'column', sm: 'row' }}
                          spacing={2}
                          justifyContent="space-between"
                          alignItems={{ xs: 'flex-start', sm: 'center' }}
                        >
                          <Stack spacing={0.5}>
                            <Typography variant="subtitle1" fontWeight={600}>
                              {line.title}
                            </Typography>
                            {line.variantSummary ? (
                              <Typography variant="body2" color="text.secondary">
                                {line.variantSummary.replace(/\/ weightGrams: [0-9]+/g, "")}
                              </Typography>
                            ) : null}
                            <Typography variant="caption" color="text.secondary">
                              {line.priceModel === 'fixed'
                                ? `تعداد: ${line.qty ?? 0}`
                                : `مقدار: ${line.requestedQty ?? 0} ${line.requestedUnit ?? line.unitOfMeasure ?? ''}`}
                            </Typography>
                          </Stack>
                          <Typography variant="subtitle1" fontWeight={700}>
                            {formatPrice(line.lineTotal)}
                          </Typography>
                        </Stack>
                      ))}
                    </Stack>

                    <Stack
                      direction={{ xs: 'column', md: 'row' }}
                      spacing={2}
                      justifyContent="space-between"
                      alignItems={{ xs: 'flex-start', md: 'center' }}
                    >
                      <Typography variant="body2" color="text.secondary">
                        جمع محصول: {formatPrice(order.subtotal)} • تخفیف: {formatPrice(order.discountTotal)} • هزینه ارسال:{' '}
                        {formatPrice(order.shippingTotal)}
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="baseline">
                        <Typography variant="body2" color="text.secondary">
                          مبلغ پرداختی:
                        </Typography>
                        <Typography variant="h5" fontWeight={800}>
                          {formatPrice(order.grandTotal)}
                        </Typography>
                      </Stack>
                    </Stack>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}

        {sortedOrders.length > 0 ? (
          <Box
            sx={{
              mt: { xs: 6, md: 8 },
              textAlign: 'center',
            }}
          >
            <Typography variant="body2" color="text.secondary">
              سفارش‌های قدیمی‌تر در حال حاضر نمایش داده نمی‌شوند. برای مشاهده جزئیات بیشتر با پشتیبانی تماس بگیرید.
            </Typography>
          </Box>
        ) : null}
      </Container>
    </Box>
  );
}
