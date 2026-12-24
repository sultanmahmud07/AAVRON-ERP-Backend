import { Types } from "mongoose";

export interface ISupplier {
    _id?: Types.ObjectId;
    supplierCode: string;
    name: string;
    companyName?: string;
    email?: string;
    phone?: string;
    country?: string;
    city?: string;
    address?: string;
    logo?: string;
    notes?: string;
    vendor: Types.ObjectId;
    branch?: Types.ObjectId;
    status: "Active" | "Inactive";
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
