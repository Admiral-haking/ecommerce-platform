'use server';

import { revalidatePath } from 'next/cache';

import { updateInvoiceProgress, updateInvoiceStatus } from '@/orders/services/invoiceService';
import type { InvoiceDocument } from '@/orders/models/Invoice';
import type { InvoiceProgressState } from '@/orders/constants/progress';

export async function changeInvoiceStatusAction(invoiceId: string, status: InvoiceDocument['status']) {
  if (!invoiceId) {
    return { ok: false as const, reason: 'missing_id' };
  }

  const result = await updateInvoiceStatus(invoiceId, status);
  if (!result.ok) {
    return { ok: false as const, reason: result.reason };
  }

  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${invoiceId}`);

  return { ok: true as const };
}

export async function changeInvoiceProgressAction(
  invoiceId: string,
  progress: InvoiceProgressState,
  trackingCode?: string,
) {
  if (!invoiceId) {
    return { ok: false as const, reason: 'missing_id' };
  }

  const result = await updateInvoiceProgress(invoiceId, progress, { trackingCode });
  if (!result.ok) {
    return { ok: false as const, reason: result.reason };
  }

  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${invoiceId}`);

  return { ok: true as const };
}
