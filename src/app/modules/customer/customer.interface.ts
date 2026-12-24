import { Types } from "mongoose";

export enum CUSTOMER_SOURCE {
    WEBSITE_SIGNUP = "WEBSITE_SIGNUP",
    WEBSITE_ORDER = "WEBSITE_ORDER",
    GUEST_ORDER = "GUEST_ORDER",
    DASHBOARD_MANUAL = "DASHBOARD_MANUAL",
    POS = "POS",
}

export interface ICustomer {
    _id?: Types.ObjectId;
    customerCode: string;
    vendor: Types.ObjectId;
    branch?: Types.ObjectId;
    user?: Types.ObjectId;
    name: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    country?: string;
    source: CUSTOMER_SOURCE;
    totalOrders: number;
    totalSpent: number;
    lastOrderNumber?: string;
    lastOrderAt?: Date;
    status: "Active" | "Inactive";
    notes?: string;
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
