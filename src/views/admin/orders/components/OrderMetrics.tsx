'use client';

import { Card, CardContent, Grid, LinearProgress, Stack, Typography } from '@mui/material';
import PaidRoundedIcon from '@mui/icons-material/PaidRounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';

import { formatToman, STATUS_LABELS, STATUS_COLORS, type InvoiceStatus } from '../constants';

export interface StatusMetric {
  status: InvoiceStatus;
  count: number;
  revenue: number;
}

interface OrderMetricsProps {
  totalCount: number;
  totalRevenue: number;
  metrics: StatusMetric[];
}

export default function OrderMetrics({ totalCount, totalRevenue, metrics }: OrderMetricsProps) {
  return (
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, md: 4 }}>
        <Card sx={{
          height: '100%',
          background: 'linear-gradient(135deg, #6A11CB 0%, #2575FC 100%)',
          color: '#fff',
        }}>
          <CardContent>
            <Stack spacing={2}>
              <Stack direction="row" alignItems="center" justifyContent="space-between">
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  خلاصه فروش
                </Typography>
                <PaidRoundedIcon fontSize="large" sx={{ opacity: 0.7 }} />
              </Stack>
              <Typography variant="h3" sx={{ fontWeight: 800 }}>
                {formatToman(totalRevenue)}
              </Typography>
              <Typography variant="body2" sx={{ opacity: 0.85 }}>
                مجموع دریافتی سفارش‌های بسته‌بندی شده در سیستم.
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <ReceiptLongRoundedIcon fontSize="small" sx={{ opacity: 0.7 }} />
                <Typography variant="subtitle2">{totalCount.toLocaleString('fa-IR')} سفارش ثبت شده</Typography>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Grid>

      {metrics.map((metric) => {
        const { bg, color, border } = STATUS_COLORS[metric.status];
        const share = totalCount > 0 ? Math.round((metric.count / totalCount) * 100) : 0;
        return (
          <Grid key={metric.status} size={{ xs: 12, sm: 6, md: 4 }}>
            <Card
              variant="outlined"
              sx={{
                height: '100%',
                borderColor: border,
                bgcolor: bg,
              }}
            >
              <CardContent>
                <Stack spacing={1.5}>
                  <Typography variant="subtitle1" sx={{ color, fontWeight: 700 }}>
                    {STATUS_LABELS[metric.status]}
                  </Typography>
                  <Typography variant="h5" sx={{ fontWeight: 800, color }}>
                    {metric.count.toLocaleString('fa-IR')} سفارش
                  </Typography>
                  <Typography variant="body2" sx={{ color: `${color}CC` }}>
                    {formatToman(metric.revenue)}
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={share}
                    sx={{
                      height: 6,
                      borderRadius: 999,
                      bgcolor: `${color}22`,
                      '& .MuiLinearProgress-bar': {
                        bgcolor: color,
                        borderRadius: 999,
                      },
                    }}
                  />
                  <Typography variant="caption" sx={{ color: `${color}99` }}>
                    سهم {share}% از کل سفارش‌ها
                  </Typography>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
        );
      })}
    </Grid>
  );
}
