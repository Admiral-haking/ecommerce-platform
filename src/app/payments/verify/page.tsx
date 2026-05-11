import type { Metadata } from "next";
import { ReactElement } from "react";
import { connectMongoose } from "@/lib/mongoose";
import { verifyQuerySchema } from "@/payments/paymentSchemas";
import { markTransactionFailed, verifyAndFinalize } from "@/payments/paymentService";
import { InvoiceModel } from "@/models/Invoice";
import { updateInvoiceStatus } from "@/orders/services/invoiceService";
import PaymentVerificationView from "@/views/payment";
import { generatePageMetadata } from "@/seo/services/metadataGenerator";

interface VerifyPageProps {
  searchParams?: Record<string, string | string[] | undefined>;
}

function toStringValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

async function cancelPendingInvoice(invoiceId: string) {
  try {
    const result = await updateInvoiceStatus(invoiceId, "canceled");
    if (!result.ok && result.reason !== "invalid_transition" && result.reason !== "not_found") {
      console.warn(`Failed to cancel invoice ${invoiceId} after payment failure: ${result.reason}`);
    }
  } catch (error) {
    console.error(`Error canceling invoice ${invoiceId} after payment failure`, error);
  }
}

async function renderResult(parsed: ReturnType<typeof verifyQuerySchema.safeParse>): Promise<ReactElement> {
  if (!parsed.success) {
    return (
      <PaymentVerificationView
        status={false}
      />
    );
  }

  const { Authority, Status, invoiceId, tx } = parsed.data;

  if (Status !== 'OK') {
    await Promise.all([
      markTransactionFailed(tx, Authority, 'canceled', `gateway_status_${Status}`),
      cancelPendingInvoice(invoiceId),
    ]);
    return (
      <PaymentVerificationView
        status={false}
      />
    );
  }

  try {
    const result = await verifyAndFinalize({ authority: Authority, invoiceId, transactionId: tx });
    if (result.ok) {
      const invoice = await InvoiceModel.findById(invoiceId).lean();
      return (
        <PaymentVerificationView
          status
          invoiceNumber={invoice?.number}
        />
      );
    }

    await cancelPendingInvoice(invoiceId);
    return (
      <PaymentVerificationView
        status={false}
        message={result.message}
      />
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'verification_failed';
    await Promise.all([
      markTransactionFailed(tx, Authority, 'failed', message),
      cancelPendingInvoice(invoiceId),
    ]);
    return (
      <PaymentVerificationView
        status={false}
        message={message}
      />
    );
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const { metadata } = await generatePageMetadata({ slug: "/payments/verify" });
  return metadata;
}

export default async function VerifyPage({ searchParams }: VerifyPageProps) {
  await connectMongoose();

  searchParams = await searchParams;
  const parsed = verifyQuerySchema.safeParse({
    Authority: toStringValue(searchParams?.Authority),
    Status: toStringValue(searchParams?.Status),
    invoiceId: toStringValue(searchParams?.invoiceId),
    tx: toStringValue(searchParams?.tx),
  });

  return renderResult(parsed);
}
