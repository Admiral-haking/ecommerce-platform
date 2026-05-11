import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const COLLECTION = 'site_config';

const smsTemplateSchema = new Schema(
  {
    template: { type: String, required: true, trim: true },
    variables: { type: [String], default: [], validate: (value: unknown[]) => Array.isArray(value) },
  },
  { _id: false }
);

const siteConfigSchema = new Schema(
  {
    isOnboardingComplete: { type: Boolean, default: false },
    requiredKeys: { type: [String], default: undefined },
    values: { type: Schema.Types.Mixed, default: {} },
    smsTemplates: {
      orderConfirmation: { type: smsTemplateSchema, default: undefined },
      paymentReceipt: { type: smsTemplateSchema, default: undefined },
      loginCode: { type: smsTemplateSchema, default: undefined },
      shipmentTracking: { type: smsTemplateSchema, default: undefined },
    },
  },
  { timestamps: true }
);

export type SiteConfigDocument = InferSchemaType<typeof siteConfigSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const SiteConfigModel =
  (mongoose.models.SiteConfig as mongoose.Model<SiteConfigDocument>) ||
  mongoose.model<SiteConfigDocument>('SiteConfig', siteConfigSchema, COLLECTION);
