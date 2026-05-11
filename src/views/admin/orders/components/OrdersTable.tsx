'use client';

import Link from 'next/link';
import {
  Box,
  Card,
  CardContent,
  Chip,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';

import { formatToman, PROGRESS_LABELS, type InvoiceStatus, type InvoiceProgressState } from '../constants';
import StatusChip from './StatusChip';
import AppPagination from '@/components/search/pagination';

const dateFormatter = new Intl.DateTimeFormat('fa-IR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export interface OrdersTableInvoice {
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
  progressState?: InvoiceProgressState | null;
  progressInProgressAt?: string | null;
  progressPackagedPostedAt?: string | null;
  progressOrderFinishedAt?: string | null;
  progressTrackingCode?: string | null;
}

interface OrdersTableProps {
  invoices: OrdersTableInvoice[];
  page: number;
  pages: number;
}

export default function OrdersTable({ invoices, page, pages }: OrdersTableProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 4, overflow: 'hidden' }}>
      <CardContent sx={{ p: 0 }}>
        <TableContainer>
          <Table sx={{ minWidth: 960 }} size='small' >
            <TableHead>
              <TableRow sx={{ '& th': { bgcolor: 'rgba(145, 158, 171, 0.08)', fontWeight: 700 } }}>
                <TableCell>کد فاکتور</TableCell>
                <TableCell>مشتری</TableCell>
                <TableCell>زمان ثبت</TableCell>
                <TableCell align="right">جمع کل</TableCell>
                <TableCell align="right">حمل و نقل</TableCell>
                <TableCell align="right">تخفیف</TableCell>
                <TableCell align="center">آیتم‌ها</TableCell>
                <TableCell align="center">پیشرفت ارسال</TableCell>
                <TableCell align="center">وضعیت</TableCell>
                <TableCell align="center">جزئیات</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10}>
                    <Box sx={{ py: 6 }}>
                      <Stack spacing={2} alignItems="center">
                        <ReceiptLongRoundedIcon sx={{ fontSize: 48, opacity: 0.4 }} />
                        <Typography variant="subtitle1" color="text.secondary">
                          سفارشی برای نمایش وجود ندارد.
                        </Typography>
                      </Stack>
                    </Box>
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((invoice) => {
                  const progressState = invoice.progressState ?? null;
                  const progressLabel = progressState ? PROGRESS_LABELS[progressState].title : 'ثبت نشده';
                  const progressDate =
                    progressState === 'order-finished'
                      ? invoice.progressOrderFinishedAt
                      : progressState === 'packaged-posted'
                        ? invoice.progressPackagedPostedAt
                        : progressState === 'in-progress'
                          ? invoice.progressInProgressAt
                          : undefined;
                  const trackingCode =
                    progressState === 'packaged-posted' ? invoice.progressTrackingCode ?? null : null;

                  return (
                    <TableRow
                      key={invoice.id}
                      hover
                      sx={{ '&:last-of-type td': { borderBottom: 0 }, cursor: 'pointer' }}
                      component={Link}
                      href={`/admin/orders/${invoice.id}`}
                    >
                    <TableCell>
                      <Stack spacing={0.5}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                          #{invoice.number}
                        </Typography>
                        {invoice.appliedOfferCode ? (
                          <Chip label={`کد ${invoice.appliedOfferCode}`} size="small" color="secondary" variant="outlined" />
                        ) : null}
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Stack spacing={0.4}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                          {invoice.customerName || 'مشخص نشده'}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {invoice.customerPhone || '—'}
                        </Typography>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" color="text.secondary">
                        {dateFormatter.format(new Date(invoice.createdAt))}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {formatToman(invoice.grandTotal)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" color="text.secondary">
                        {formatToman(invoice.shippingTotal)}
                      </Typography>
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2" color={invoice.discountTotal > 0 ? 'error.main' : 'text.secondary'}>
                        {invoice.discountTotal > 0 ? `-${formatToman(invoice.discountTotal)}` : '—'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title={`حمل توسط ${invoice.transportName}`}>
                        <Chip label={`${invoice.lineCount} آیتم`} size="small" />
                      </Tooltip>
                    </TableCell>
                    <TableCell align="center">
                      <Stack spacing={0.5} alignItems="center">
                        <Chip
                          label={progressLabel}
                          size="small"
                          color={
                            progressState === 'order-finished'
                              ? 'success'
                              : progressState
                                ? 'info'
                                : 'default'
                          }
                          variant={progressState ? 'filled' : 'outlined'}
                        />
                        {progressDate ? (
                          <Typography variant="caption" color="text.secondary">
                            {dateFormatter.format(new Date(progressDate))}
                          </Typography>
                        ) : null}
                        {trackingCode ? (
                          <Tooltip title="شماره پیگیری پستی">
                            <Typography variant="caption" color="text.secondary">
                              {trackingCode}
                            </Typography>
                          </Tooltip>
                        ) : null}
                      </Stack>
                    </TableCell>
                    <TableCell align="center">
                      <StatusChip status={invoice.status} />
                    </TableCell>
                    <TableCell align="center" sx={{ minWidth: 100 }}>
                      <IconButton size="small" component={Link} href={`/admin/orders/${invoice.id}`}>
                        <OpenInNewRoundedIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </CardContent>
      {invoices.length > 0 ? (
        <Box sx={{ px: 3, py: 2, display: 'flex', justifyContent: 'flex-end' }}>
          <AppPagination page={page} pages={pages} />
        </Box>
      ) : null}
    </Card>
  );
}
