import { Types } from "mongoose";

export enum VENDOR_STATUS {
    PENDING = "PENDING",
    ACTIVE = "ACTIVE",
    SUSPENDED = "SUSPENDED",
    INACTIVE = "INACTIVE",
}

export interface IVendorSettings {
    currency?: string;
    timezone?: string;
    taxRate?: number;
}

export interface IVendor {
    _id?: Types.ObjectId;
    name: string;
    slug: string;
    shortName?: string;
    businessType?: string;
    tagline?: string;
    description?: string;
    logo?: string;
    banner?: string;
    iconBg?: string;
    email: string;
    phone: string;
    address?: string;
    website?: string;
    owner: Types.ObjectId;
    status: VENDOR_STATUS;
    commissionRate?: number;
    settings?: IVendorSettings;
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
