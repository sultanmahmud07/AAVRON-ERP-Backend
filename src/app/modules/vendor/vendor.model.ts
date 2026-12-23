import { model, Schema } from "mongoose";
import { IVendor, VENDOR_STATUS } from "./vendor.interface";

const vendorSettingsSchema = new Schema(
    {
        currency: { type: String, default: "BDT", trim: true },
        timezone: { type: String, default: "Asia/Dhaka", trim: true },
        taxRate: { type: Number, default: 0, min: 0, max: 100 },
    },
    { _id: false }
);

const vendorSchema = new Schema<IVendor>(
    {
        name: { type: String, required: true, unique: true, trim: true },
        slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
        shortName: { type: String, trim: true },
        businessType: { type: String, default: "Main Enterprise", trim: true },
        tagline: { type: String, trim: true },
        description: { type: String, trim: true },
        logo: { type: String, trim: true },
        banner: { type: String, trim: true },
        iconBg: { type: String, default: "#a855f7", trim: true },
        email: { type: String, required: true, trim: true, lowercase: true },
        phone: { type: String, required: true, trim: true },
        address: { type: String, trim: true },
        website: { type: String, trim: true },
        owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
        status: {
            type: String,
            enum: Object.values(VENDOR_STATUS),
            default: VENDOR_STATUS.ACTIVE,
        },
        commissionRate: { type: Number, default: 0, min: 0, max: 100 },
        settings: { type: vendorSettingsSchema, default: () => ({}) },
        isDeleted: { type: Boolean, default: false },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

vendorSchema.index({ owner: 1 });
vendorSchema.index({ status: 1 });

export const Vendor = model<IVendor>("Vendor", vendorSchema);
