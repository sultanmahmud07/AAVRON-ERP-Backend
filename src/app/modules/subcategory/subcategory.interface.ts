import { Types } from "mongoose";

export interface ISubcategory {
    _id?: Types.ObjectId;
    name: string;
    slug: string;
    category: Types.ObjectId;
    description?: string;
    image?: string;
    metaTitle?: string;
    metaDescription?: string;
    metaKeywords?: string[];
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    status?: "Active" | "Inactive";
    createdAt?: Date;
    updatedAt?: Date;
}
