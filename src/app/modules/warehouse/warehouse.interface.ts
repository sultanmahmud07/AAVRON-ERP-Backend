import { Types } from "mongoose";

export interface IWarehouse {
    _id?: Types.ObjectId;
    warehouseCode: string;
    name: string;
    contactPerson: string;
    contactUser?: Types.ObjectId;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    capacity: number;
    used: number;
    vendor: Types.ObjectId;
    branch?: Types.ObjectId;
    status: "Active" | "Inactive";
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
