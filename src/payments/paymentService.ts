import mongoose from 'mongoose';
import { connectMongoose } from '@/lib/mongoose';
import { buildCallbackUrl, ensureAppBaseUrl, normalizeCallbackPath } from '@/payments/paymentCalc';
import { getZarinpalClient } from '@/payments/zarinpalAdapter';
import { PaymentTransactionModel, type PaymentTransactionDocument } from '@/models/Payment';
import { InvoiceModel, type InvoiceDocument } from '@/models/Invoice';
import { updateInvoiceStatus } from '@/orders/services/invoiceService';
import { supportsMongoTransactions } from '@/lib/mongo';

interface CreatePaymentInput {
  invoiceId: string;
  userId: string;
  amount: number;
  description?: string;
  email?: string;
  mobile?: string;
}

interface CreatePaymentResult {
  gatewayUrl: string;
  authority: string;
  transactionId: string;
}

interface VerifyInput {
  authority: string;
  invoiceId: string;
  transactionId: string;
}

interface VerifyResult {
  ok: boolean;
  code: number;
  refId?: string;
  message?: string;
}

function getZarinpalEnv() {
  const merchantId = process.env.ZARINPAL_MERCHANT_ID;
  if (!merchantId) {
    throw new Error('ZARINPAL_MERCHANT_ID is not configured');
  }

  const sandbox = process.env.ZARINPAL_SANDBOX === 'true' || process.env.NODE_ENV === 'development';
  return { merchantId, sandbox };
}

function getCallbackBase() {
  const baseUrl = ensureAppBaseUrl(process.env.APP_BASE_URL);
  const callbackPath = normalizeCallbackPath(process.env.PAYMENT_CALLBACK_PATH);
  return { baseUrl, callbackPath };
}

async function loadInvoice(invoiceId: string) {
  const invoice = await InvoiceModel.findById(invoiceId).exec();
  if (!invoice) {
    throw new Error('invoice_not_found');
  }
  return invoice;
}

function ensureInvoicePayable(invoice: InvoiceDocument, amount: number) {
  if (invoice.status === 'paid') {
    throw new Error('invoice_already_paid');
  }
  if (invoice.grandTotal !== amount) {
    throw new Error('invoice_amount_mismatch');
  }
}

export async function createPaymentForInvoice(input: CreatePaymentInput): Promise<CreatePaymentResult> {
  await connectMongoose();

  const invoice = await loadInvoice(input.invoiceId);
  ensureInvoicePayable(invoice, input.amount);

  if (invoice.userId?.toString() !== input.userId) {
    throw new Error('invoice_user_mismatch');
  }

  const { baseUrl, callbackPath } = getCallbackBase();
  const env = getZarinpalEnv();
  const client = getZarinpalClient(env);

  const transactionId = new mongoose.Types.ObjectId();
  const callbackURL = buildCallbackUrl(baseUrl, callbackPath, input.invoiceId, transactionId);

  const description = input.description ?? `Payment for invoice ${invoice.number ?? input.invoiceId}`;

  const transaction = await PaymentTransactionModel.create({
    _id: transactionId,
    invoiceId: input.invoiceId,
    userId: input.userId,
    amount: input.amount,
    description,
    email: input.email,
    mobile: input.mobile,
    callbackURL,
    gateway: 'zarinpal',
    status: 'initiated',
    meta: {
      invoiceNumber: invoice.number,
    },
  });

  try {
    const metadata: Record<string, string> = {
      invoiceId: input.invoiceId,
      transactionId: transaction._id.toString(),
    };

    const requestEmail = transaction.email ?? undefined;
    const requestMobile = transaction.mobile ?? undefined;

    const { authority, gatewayUrl } = await client.requestPayment({
      amount: transaction.amount,
      description,
      callbackURL,
      email: requestEmail,
      mobile: requestMobile,
      metadata,

    });

    await PaymentTransactionModel.updateOne(
      { _id: transaction._id },
      {
        $set: {
          authority,
          status: 'requested',
          callbackURL,
        },
      }
    );

    return { gatewayUrl, authority, transactionId: transaction._id.toString() };
  } catch (error) {
    const requestError = error as { code?: number; message?: string };
    await PaymentTransactionModel.updateOne(
      { _id: transaction._id },
      {
        $set: {
          status: 'failed',
          errorMessage: error instanceof Error ? error.message : 'request_failed',
          errorCode: requestError.code,
        },
      }
    );
    throw error;
  }
}

export async function markRedirected(transactionId: string) {
  await connectMongoose();
  await PaymentTransactionModel.updateOne(
    { _id: transactionId, status: { $in: ['requested', 'initiated'] } },
    { $set: { status: 'redirected' } }
  ).exec();
}

async function setTransactionStatus(
  transactionId: string,
  status: PaymentTransactionDocument['status'],
  updates: Partial<PaymentTransactionDocument> & { verifyPayload?: unknown; errorCode?: number; errorMessage?: string }
) {
  await PaymentTransactionModel.updateOne({ _id: transactionId }, { $set: { status, ...updates } }).exec();
}

export async function markTransactionFailed(
  transactionId: string,
  authority: string | undefined,
  status: 'failed' | 'canceled',
  errorMessage?: string
) {
  await connectMongoose();
  const updates: Partial<PaymentTransactionDocument> = {
    status,
    errorMessage,
  };

  if (authority) {
    updates.authority = authority;
  }

  await PaymentTransactionModel.updateOne(
    { _id: transactionId, status: { $ne: 'paid' } },
    { $set: updates }
  ).exec();
}

export async function verifyAndFinalize(input: VerifyInput): Promise<VerifyResult> {
  await connectMongoose();

  const env = getZarinpalEnv();
  const client = getZarinpalClient(env);

  const transaction = await PaymentTransactionModel.findOne({
    $or: [{ _id: input.transactionId }, { authority: input.authority }],
  }).exec();

  if (!transaction) {
    throw new Error('transaction_not_found');
  }

  if (transaction.invoiceId.toString() !== input.invoiceId) {
    throw new Error('transaction_invoice_mismatch');
  }

  if (!transaction.authority) {
    transaction.authority = input.authority;
    await transaction.save();
  }

  const authority = transaction.authority;
  if (!authority) {
    throw new Error('transaction_authority_missing');
  }

  if (transaction.status === 'paid') {
    return {
      ok: true,
      code: 100,
      refId: transaction.refId ?? undefined,
    };
  }

  if (!['requested', 'redirected'].includes(transaction.status)) {
    return {
      ok: false,
      code: transaction.errorCode ?? 0,
      refId: transaction.refId ?? undefined,
      message: transaction.errorMessage ?? `transaction_status_${transaction.status}`,
    };
  }

  const invoice = await InvoiceModel.findById(transaction.invoiceId).exec();
  if (!invoice) {
    throw new Error('invoice_not_found');
  }

  ensureInvoicePayable(invoice, transaction.amount);

  const verifyResult = await client.verifyPayment({ authority, amount: transaction.amount });

  if (verifyResult.ok || verifyResult.code === 101) {
    const applyPayment = async (session?: mongoose.ClientSession) => {
      const txDoc = await PaymentTransactionModel.findById(transaction._id)
        .session(session ?? null);
      if (!txDoc) {
        throw new Error('transaction_not_found');
      }
      if (txDoc.status !== 'paid') {
        txDoc.status = 'paid';
        txDoc.refId = verifyResult.refId ?? txDoc.refId;
        txDoc.verifyPayload = verifyResult.raw;
        txDoc.errorCode = undefined;
        txDoc.errorMessage = undefined;
        await txDoc.save({ session });
      }

      const statusResult = await updateInvoiceStatus(invoice._id.toString(), 'paid', session);
      if (!statusResult.ok) {
        throw new Error(`invoice_status_update_failed:${statusResult.reason}`);
      }
    };

    if (!supportsMongoTransactions()) {
      await applyPayment();
    } else {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          await applyPayment(session);
        });
      } catch (error) {
        if ((error as { code?: number }).code === 20) {
          await applyPayment();
        } else {
          throw error;
        }
      } finally {
        await session.endSession();
      }
    }

    return {
      ok: true,
      code: verifyResult.code === 101 ? 101 : 100,
      refId: (verifyResult.refId ?? transaction.refId) ?? undefined,
    };
  }

  await setTransactionStatus(transaction._id.toString(), 'failed', {
    verifyPayload: verifyResult.raw,
    errorCode: verifyResult.code,
    errorMessage: `verification_failed_${verifyResult.code}`,
  });

  return {
    ok: false,
    code: verifyResult.code,
    message: `verification_failed_${verifyResult.code}`,
  };
}
