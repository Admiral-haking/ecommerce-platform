'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { Alert, Card, CardContent, Container, Divider, Stack, Typography } from '@mui/material';

import OrdersTable, { type OrdersTableInvoice } from './components/OrdersTable';
import OrderMetrics, { type StatusMetric } from './components/OrderMetrics';
import StatusFilterChips from './components/StatusFilterChips';
import SearchBox from '@/components/search';
import Splash from '@/components/splash';
import { formatToman, INVOICE_STATUSES, type InvoiceStatus } from './constants';

export interface OrdersAdminViewProps {
  page?: number;
  status?: string | null;
  q?: string | null;
}

interface OrdersApiResponse {
  invoices: OrdersTableInvoice[];
  page: number;
  pages: number;
  totalCount: number;
  totalRevenue: number;
  statusMetrics: StatusMetric[];
  currentStatus: 'all' | InvoiceStatus;
}

const fetcher = async (url: string): Promise<OrdersApiResponse> => {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) {
    const message = (await response.text().catch(() => '')) || response.statusText;
    throw new Error(message || 'خطا در دریافت سفارش‌ها');
  }
  return response.json();
};

function normalizePage(value?: number): number {
  if (!value || Number.isNaN(value) || value < 1) {
    return 1;
  }
  return Math.floor(value);
}

function normalizeStatus(value?: string | null): 'all' | InvoiceStatus {
  if (!value) return 'all';
  return (INVOICE_STATUSES.includes(value as InvoiceStatus) ? value : 'all') as 'all' | InvoiceStatus;
}

export default function OrdersAdminView({ page = 1, status, q }: OrdersAdminViewProps) {
  const currentPage = normalizePage(page);
  const currentStatus = normalizeStatus(status);
  const endpoint = useMemo(() => {
    const params = new URLSearchParams();
    params.set('page', currentPage.toString());
    if (currentStatus !== 'all') {
      params.set('status', currentStatus);
    }
    const query = q?.trim();
    if (query) {
      params.set('q', query);
    }
    return `/api/admin/orders?${params.toString()}`;
  }, [currentPage, currentStatus, q]);

  const { data, error, isLoading } = useSWR(endpoint, fetcher, {
    keepPreviousData: true,
  });

  if (isLoading) {
    return (
      <Container maxWidth="lg" sx={{ py: 6 }}>
        <Splash />
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="lg" sx={{ py: 6 }}>
        <Alert severity="error">
          {error instanceof Error ? error.message : 'خطا در دریافت سفارش‌ها'}
        </Alert>
      </Container>
    );
  }

  const totalCount = data?.totalCount ?? 0;
  const totalRevenue = data?.totalRevenue ?? 0;
  const metrics = data?.statusMetrics ?? INVOICE_STATUSES.map<StatusMetric>((statusKey) => ({
    status: statusKey,
    count: 0,
    revenue: 0,
  }));
  const invoices = data?.invoices ?? [];
  const pages = data?.pages ?? 1;
  const resolvedStatus = data?.currentStatus ?? currentStatus;

  return (
    <Container maxWidth="lg" sx={{ py: 6 }}>
      <Stack spacing={4}>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <div>
            <Typography variant="h4" sx={{ fontWeight: 800 }}>
              مدیریت سفارش‌ها و فاکتورها
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {`تا کنون ${totalCount.toLocaleString('fa-IR')} سفارش پردازش شده و ${formatToman(totalRevenue)} ثبت شده است.`}
            </Typography>
          </div>
        </Stack>

        <OrderMetrics totalCount={totalCount} totalRevenue={totalRevenue} metrics={metrics} />

        <Card variant="outlined" sx={{ borderRadius: 4 }}>
          <CardContent>
            <Stack spacing={3}>
              <Stack
                direction={{ xs: 'column', md: 'row' }}
                spacing={2}
                alignItems={{ xs: 'flex-start', md: 'center' }}
                justifyContent="space-between"
              >
                <SearchBox
                  onSearchUrl="/admin/orders"
                  initialQuery={q ?? ''}
                  preserveQueryParams
                  placeholder="جستجو بر اساس کد سفارش، نام یا تلفن"
                />
                <StatusFilterChips currentStatus={resolvedStatus} query={q ?? undefined} />
              </Stack>
              <Divider />
              <OrdersTable invoices={invoices} page={currentPage} pages={pages} />
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </Container>
  );
}
