import { Types } from "mongoose";

export interface IBrand {
    _id?: Types.ObjectId;
    name: string;
    slug: string;
    logo?: string;
    description?: string;
    website?: string;
    productCount?: number;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    status: "Active" | "Inactive";
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
