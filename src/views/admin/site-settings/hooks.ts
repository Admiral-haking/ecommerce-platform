'use client';

import { useCallback, useEffect, useState } from 'react';

import type { AvatarVariantIds } from '@/types';

export type SmsTemplateKind = 'loginCode' | 'orderConfirmation' | 'paymentReceipt' | 'shipmentTracking';

export interface SmsTemplateConfigEntry {
  template?: string | null;
  variables?: string[] | null;
}

export type SmsTemplateSettingsMap = Partial<Record<SmsTemplateKind, SmsTemplateConfigEntry | null>>;

export interface SiteInfoDTO {
  _id?: string;
  appName: string;
  description?: string;
  addresses?: { label?: string; address: string }[];
  bio?: string;
  phones?: { label?: string; number: string }[];
  socials?: { platform: string; url: string }[];
  customData?: Record<string, unknown>;
  logo?: AvatarVariantIds | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SiteConfigDTO {
  _id?: string;
  isOnboardingComplete: boolean;
  requiredKeys?: string[];
  values?: Record<string, unknown>;
  smsTemplates?: SmsTemplateSettingsMap | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface EnvVariableSummary {
  key: string;
  label: string;
  description: string;
  category: string;
  secret?: boolean;
  optional?: boolean;
  docUrl?: string;
  example?: string;
  present: boolean;
  value?: string | null;
  maskedValue?: string | null;
}

function parseError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'خطا در برقراری ارتباط با سرور';
}

interface UseSiteInfoOptions {
  skip?: boolean;
}

export function useSiteInfo(options: UseSiteInfoOptions = {}) {
  const { skip = false } = options;
  const [data, setData] = useState<SiteInfoDTO | null>(null);
  const [loading, setLoading] = useState(!skip);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(
    async (signal?: AbortSignal) => {
      if (skip) {
        return;
      }
      try {
        setLoading(true);
        const response = await fetch('/api/settings/site-info', {
          credentials: 'include',
          signal,
        });

        if (!response.ok) {
          const message = (await response.text().catch(() => '')) || response.statusText;
          throw new Error(message || 'Failed to load site info');
        }

        const json = (await response.json()) as { data?: SiteInfoDTO | null };
        if (signal?.aborted) {
          return;
        }
        setData(json.data ?? null);
        setError(null);
      } catch (err) {
        if (signal?.aborted || skip) {
          return;
        }
        setError(parseError(err));
      } finally {
        if (!signal?.aborted && !skip) {
          setLoading(false);
        }
      }
    },
    [skip],
  );

  useEffect(() => {
    if (skip) {
      return;
    }
    const controller = new AbortController();
    void fetchData(controller.signal);
    return () => controller.abort();
  }, [fetchData, skip]);

  const refresh = useCallback(async () => {
    if (skip) {
      return;
    }
    await fetchData();
  }, [fetchData, skip]);

  return { data, loading, error, refresh };
}

export function useSiteConfig() {
  const [data, setData] = useState<SiteConfigDTO | null>(null);
  const [status, setStatus] = useState<boolean | null>(null);
  const [envSummary, setEnvSummary] = useState<EnvVariableSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      const response = await fetch('/api/settings/site-config', {
        credentials: 'include',
        signal,
      });

      if (!response.ok) {
        const message = (await response.text().catch(() => '')) || response.statusText;
        throw new Error(message || 'Failed to load site configuration');
      }

      const json = (await response.json()) as {
        data?: SiteConfigDTO | null;
        status?: boolean;
        env?: EnvVariableSummary[];
      };
      if (signal?.aborted) {
        return;
      }
      setData(json.data ?? null);
      setStatus(typeof json.status === 'boolean' ? json.status : null);
      setEnvSummary(Array.isArray(json.env) ? json.env : []);
      setError(null);
    } catch (err) {
      if (signal?.aborted) {
        return;
      }
      setError(parseError(err));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchData(controller.signal);
    return () => controller.abort();
  }, [fetchData]);

  const refresh = useCallback(async () => {
    await fetchData();
  }, [fetchData]);

  return { data, status, envSummary, loading, error, refresh };
}
