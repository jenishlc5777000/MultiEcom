import { Schema, type InferSchemaType, type Model } from "mongoose";
import { defineModel } from "./_shared";

/**
 * One storefront page view (Admin → Visitors). Anonymous: a random visitor id
 * and session id from first-party cookies, no IP address. Kept for 13 months.
 */
const pageViewSchema = new Schema(
  {
    path: { type: String, required: true },
    visitorId: { type: String, required: true },
    sessionId: { type: String, required: true },
    /** First page of a visit (sessions, sources and landing pages count these). */
    isEntry: { type: Boolean, default: false },
    /** Where the visit came from: Google, Instagram, Direct… (utm_source wins). */
    source: { type: String, default: "Direct" },
    referrerHost: String,
    utmCampaign: String,
    device: { type: String, default: "Desktop" }, // Mobile / Tablet / Desktop
    browser: String,
    os: String,
    country: String,
    city: String,
    signedIn: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

pageViewSchema.index({ createdAt: 1 }, { expireAfterSeconds: 400 * 24 * 3600 });
pageViewSchema.index({ createdAt: -1, isEntry: 1 });

export type PageViewDoc = InferSchemaType<typeof pageViewSchema>;
export const PageView: Model<PageViewDoc> = defineModel<PageViewDoc>("PageView", pageViewSchema);
