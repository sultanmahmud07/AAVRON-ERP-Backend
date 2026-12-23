import { z } from "zod";
import { VENDOR_STATUS } from "./vendor.interface";

const vendorSettingsZodSchema = z.object({
    currency: z.string().optional(),
    timezone: z.string().optional(),
    taxRate: z.number().min(0).max(100).optional(),
});

export const createVendorZodSchema = z.object({
    name: z.string().min(2, "Company/Vendor name must be at least 2 characters").max(120),
    slug: z.string().min(2).max(140).optional(),
    shortName: z.string().max(40).optional(),
    businessType: z.string().max(80).optional(),
    tagline: z.string().max(180).optional(),
    description: z.string().max(2000).optional(),
    iconBg: z.string().max(30).optional(),
    email: z.string().email("Valid business email is required"),
    phone: z.string().min(6, "Business phone is required"),
    address: z.string().max(300).optional(),
    website: z.string().max(250).optional(),
    owner: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid owner user ID").optional(),
    ownerName: z.string().min(2).max(80).optional(),
    ownerEmail: z.string().email("Valid owner email is required").optional(),
    ownerPassword: z.string().min(6, "Owner password must be at least 6 characters").optional(),
    ownerPhone: z.string().max(30).optional(),
    commissionRate: z.number().min(0).max(100).optional(),
    settings: vendorSettingsZodSchema.optional(),
    createDefaultBranch: z.boolean().optional(),
    defaultBranchName: z.string().optional(),
    defaultBranchCode: z.string().optional(),
});

export const updateVendorZodSchema = z.object({
    name: z.string().min(2).max(120).optional(),
    slug: z.string().min(2).max(140).optional(),
    shortName: z.string().max(40).optional(),
    businessType: z.string().max(80).optional(),
    tagline: z.string().max(180).optional(),
    description: z.string().max(2000).optional(),
    iconBg: z.string().max(30).optional(),
    email: z.string().email().optional(),
    phone: z.string().min(6).optional(),
    address: z.string().max(300).optional(),
    website: z.string().max(250).optional(),
    status: z.nativeEnum(VENDOR_STATUS).optional(),
    commissionRate: z.number().min(0).max(100).optional(),
    settings: vendorSettingsZodSchema.optional(),
});

export const updateVendorStatusZodSchema = z.object({
    status: z.nativeEnum(VENDOR_STATUS),
});
