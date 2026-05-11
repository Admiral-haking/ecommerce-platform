import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectMongoose } from '@/lib/mongoose';
import { getSiteConfig, isConfigured, updateSiteConfig } from '@/settings/services/settingsService';
import type { SiteConfigDocument } from '@/settings/models/SiteConfig';
import { requirePermission } from '@/lib/auth';
import { ENV_REQUIREMENTS } from '@/settings/site-config/env-presets';

const smsTemplateSchema = z.object({
  template: z.string().trim().min(1),
  variables: z.array(z.string().trim()).optional(),
});

const smsTemplatesSchema = z
  .object({
    loginCode: smsTemplateSchema.optional(),
    orderConfirmation: smsTemplateSchema.optional(),
    paymentReceipt: smsTemplateSchema.optional(),
    shipmentTracking: smsTemplateSchema.optional(),
  })
  .partial()
  .optional();

const updateSchema = z.object({
  isOnboardingComplete: z.boolean().optional(),
  requiredKeys: z.array(z.string()).optional(),
  values: z.record(z.string(), z.unknown()).optional(),
  smsTemplates: smsTemplatesSchema,
});

function maskSecretValue(value: string | undefined, secret?: boolean): string | null {
  if (!value) {
    return null;
  }
  if (!secret) {
    return value;
  }
  if (value.length <= 6) {
    return '*'.repeat(value.length);
  }
  return `${value.slice(0, 3)}***${value.slice(-3)}`;
}

function buildEnvSummary() {
  return ENV_REQUIREMENTS.map((requirement) => {
    const rawValue = process.env[requirement.key];
    const present = typeof rawValue === 'string' && rawValue.trim().length > 0;
    return {
      ...requirement,
      present,
      value: requirement.secret ? null : rawValue ?? null,
      maskedValue: maskSecretValue(rawValue, requirement.secret),
    };
  });
}

export async function GET() {
  await connectMongoose();
  const [config, status] = await Promise.all([getSiteConfig(), isConfigured()]);
  return NextResponse.json({ data: config, status, env: buildEnvSummary() });
}

export async function PATCH(request: NextRequest) {
  await connectMongoose();
  await requirePermission(request, 'users:write');
  try {
    const body = await request.json();
    const parsed = updateSchema.parse(body);
    const config = await updateSiteConfig(parsed as Partial<SiteConfigDocument>);
    const status = await isConfigured();
    return NextResponse.json({ data: config, status });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.flatten() }, { status: 400 });
    }
    console.error('Failed to update site config', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
