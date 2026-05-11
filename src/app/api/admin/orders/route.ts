import { NextRequest, NextResponse } from 'next/server';
import type { FilterQuery } from 'mongoose';

import { connectMongoose } from '@/lib/mongoose';
import { requirePermission } from '@/lib/auth';
import { InvoiceModel, type InvoiceDocument } from '@/orders/models/Invoice';
import type { InvoiceProgressState } from '@/orders/constants/progress';

const PAGE_SIZE = 20;

const INVOICE_STATUSES = ['draft', 'pending', 'paid', 'refunded', 'canceled'] as const;
type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

interface OrdersTableInvoice {
  id: string;
  number: string;
  status: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
  grandTotal: number;
  discountTotal: number;
  shippingTotal: number;
  lineCount: number;
  customerName: string;
  customerPhone: string;
  transportName: string;
  appliedOfferCode?: string;
  progressState?: InvoiceProgressState;
  progressInProgressAt?: string;
  progressPackagedPostedAt?: string;
  progressOrderFinishedAt?: string;
  progressTrackingCode?: string;
}

interface StatusMetric {
  status: InvoiceStatus;
  count: number;
  revenue: number;
}

function resolveStatus(value?: string | null): 'all' | InvoiceStatus {
  if (!value) return 'all';
  return (INVOICE_STATUSES.includes(value as InvoiceStatus) ? value : 'all') as 'all' | InvoiceStatus;
}

function buildFilter(status: 'all' | InvoiceStatus, q?: string | null): FilterQuery<InvoiceDocument> {
  const filter: FilterQuery<InvoiceDocument> = {};
  if (status !== 'all') {
    filter.status = status;
  }
  const trimmed = q?.trim();
  if (trimmed) {
    const regex = new RegExp(trimmed, 'i');
    filter.$or = [
      { number: regex },
      { 'addressSnapshot.phone': regex },
      { 'addressSnapshot.fname': regex },
      { 'addressSnapshot.lname': regex },
      { transportName: regex },
    ];
  }
  return filter;
}

function serializeInvoice(invoice: InvoiceDocument & { createdAt: Date; updatedAt: Date }): OrdersTableInvoice {
  const customerName = [invoice.addressSnapshot?.fname, invoice.addressSnapshot?.lname]
    .filter(Boolean)
    .join(' ');
  const progressState = invoice.progress?.current as InvoiceProgressState | undefined;
  const toIsoString = (value?: Date | string | null): string | undefined => {
    if (!value) {
      return undefined;
    }
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  };

  return {
    id: invoice._id.toString(),
    number: invoice.number,
    status: invoice.status,
    createdAt: invoice.createdAt?.toISOString?.() ?? new Date(invoice.createdAt).toISOString(),
    updatedAt: invoice.updatedAt?.toISOString?.() ?? new Date(invoice.updatedAt).toISOString(),
    grandTotal: invoice.grandTotal ?? 0,
    discountTotal: invoice.discountTotal ?? 0,
    shippingTotal: invoice.shippingTotal ?? 0,
    lineCount: invoice.lines?.length ?? 0,
    customerName,
    customerPhone: invoice.addressSnapshot?.phone ?? '',
    transportName: invoice.transportName ?? '—',
    appliedOfferCode: invoice.appliedOfferCode ?? undefined,
    progressState,
    progressInProgressAt: toIsoString(invoice.progress?.inProgressAt ?? undefined),
    progressPackagedPostedAt: toIsoString(invoice.progress?.packagedPostedAt ?? undefined),
    progressOrderFinishedAt: toIsoString(invoice.progress?.orderFinishedAt ?? undefined),
    progressTrackingCode: invoice.progress?.packagedPostedTrackingNumber ?? undefined,
  };
}

export async function GET(request: NextRequest) {
  await connectMongoose();
  await requirePermission(request, 'orders:read');

  const url = new URL(request.url);
  const pageParam = Number.parseInt(url.searchParams.get('page') ?? '1', 10);
  const statusParam = url.searchParams.get('status');
  const qParam = url.searchParams.get('q');

  const page = Number.isNaN(pageParam) || pageParam < 1 ? 1 : pageParam;
  const currentStatus = resolveStatus(statusParam);
  const filter = buildFilter(currentStatus, qParam);
  const skip = (page - 1) * PAGE_SIZE;

  const [invoicesRaw, filteredCount, aggregated] = await Promise.all([
    InvoiceModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(PAGE_SIZE)
      .lean({ getters: true }),
    InvoiceModel.countDocuments(filter),
    InvoiceModel.aggregate<{ _id: InvoiceStatus; count: number; revenue: number }>([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          revenue: { $sum: '$grandTotal' },
        },
      },
    ]).exec(),
  ]);

  const metricsMap = new Map<InvoiceStatus, { count: number; revenue: number }>();
  aggregated.forEach((item) => {
    metricsMap.set(item._id, { count: item.count, revenue: item.revenue });
  });

  const statusMetrics: StatusMetric[] = INVOICE_STATUSES.map((statusKey) => ({
    status: statusKey,
    count: metricsMap.get(statusKey)?.count ?? 0,
    revenue: metricsMap.get(statusKey)?.revenue ?? 0,
  }));

  const totalCount = statusMetrics.reduce((acc, metric) => acc + metric.count, 0);
  const totalRevenue = statusMetrics.reduce((acc, metric) => acc + metric.revenue, 0);

  const invoices = invoicesRaw.map((invoice) =>
    serializeInvoice(invoice as InvoiceDocument & { createdAt: Date; updatedAt: Date }),
  );

  const pages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));

  return NextResponse.json({
    invoices,
    page,
    pages,
    totalCount,
    totalRevenue,
    statusMetrics,
    currentStatus,
  });
}
