'use client';

import {
  AutoAwesomeRounded,
  CreditScoreRounded,
  LockRounded,
  PublicRounded,
  ReceiptRounded,
  StorageRounded,
} from '@mui/icons-material';
import { Chip, Paper, Stack, Typography, alpha, Grid } from '@mui/material';
import type { EnvVariableSummary } from '../../hooks';

const CATEGORY_META: Record<
  string,
  { label: string; icon: React.ElementType; tone: 'primary' | 'secondary' | 'success' | 'warning' | 'info' }
> = {
  core: { label: 'پیکربندی عمومی', icon: PublicRounded, tone: 'primary' },
  database: { label: 'دیتابیس', icon: StorageRounded, tone: 'secondary' },
  auth: { label: 'احراز هویت', icon: LockRounded, tone: 'warning' },
  payments: { label: 'پرداخت', icon: CreditScoreRounded, tone: 'success' },
  notifications: { label: 'پیامک و اعلان', icon: ReceiptRounded, tone: 'info' },
  ai: { label: 'هوش مصنوعی', icon: AutoAwesomeRounded, tone: 'secondary' },
};

interface EnvironmentVariablesCardProps {
  envSummary: EnvVariableSummary[];
}

export default function EnvironmentVariablesCard({ envSummary }: EnvironmentVariablesCardProps) {
  if (!envSummary.length) {
    return null;
  }

  const grouped = envSummary.reduce<Record<string, EnvVariableSummary[]>>((acc, item) => {
    const category = item.category ?? 'core';
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(item);
    return acc;
  }, {});

  const orderedEntries = Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b));

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, bgcolor: (theme) => alpha(theme.palette.primary.light, 0.04) }}>
      <Stack spacing={1.5} mb={2}>
        <Typography variant="h6" fontWeight={600}>
          وضعیت متغیرهای محیطی
        </Typography>
        <Typography variant="body2" color="text.secondary">
          مقادیر زیر باید داخل فایل .env مربوط به محیط جاری ({process.env.NODE_ENV}) تنظیم شوند. مقادیر سری فقط به صورت ماسک‌شده نمایش داده می‌شوند.
        </Typography>
      </Stack>

      <Grid container spacing={2}>
        {orderedEntries.map(([category, items]) => {
          const meta = CATEGORY_META[category] ?? CATEGORY_META.core;
          const Icon = meta.icon;
          return (
            <Grid key={category} size={{ xs: 12, md: 6 }}>
              <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                <Stack direction="row" spacing={1} alignItems="center" mb={1.5}>
                  <Icon color={meta.tone} fontSize="small" />
                  <Typography variant="subtitle1" fontWeight={600}>
                    {meta.label}
                  </Typography>
                </Stack>
                <Stack spacing={1.25}>
                  {items.map((env) => (
                    <Stack key={env.key} spacing={0.5} sx={{ borderLeft: 3, borderColor: env.present ? 'success.light' : 'warning.light', pl: 1.5 }}>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="body1" fontWeight={600}>
                          {env.label}
                        </Typography>
                        <Chip
                          size="small"
                          color={env.present ? 'success' : 'error'}
                          label={env.present ? 'تنظیم شده' : 'نیاز به تنظیم'}
                        />
                      </Stack>
                      <Typography variant="body2" color="text.secondary">
                        {env.description}
                      </Typography>
                      {env.example ? (
                        <Typography variant="caption" color="text.secondary">
                          مثال: {env.example}
                        </Typography>
                      ) : null}
                      {env.secret ? (
                        <Typography variant="caption" sx={{ direction: 'ltr' }}>
                          {env.maskedValue ?? '***'}
                        </Typography>
                      ) : env.value ? (
                        <Typography variant="caption" sx={{ direction: 'ltr' }}>
                          {env.value}
                        </Typography>
                      ) : null}
                    </Stack>
                  ))}
                </Stack>
              </Paper>
            </Grid>
          );
        })}
      </Grid>
    </Paper>
  );
}
