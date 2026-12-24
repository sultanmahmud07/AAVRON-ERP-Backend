import { Types } from "mongoose";

export interface IVariant {
    _id?: Types.ObjectId;
    name: string;
    slug: string;
    type: "Attribute" | "Unit";
    shortName?: string;
    options: string[];
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    status: "Active" | "Inactive";
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
