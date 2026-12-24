import { Types } from "mongoose";

export interface ICategory {
    name: string;
    slug: string;
    description?: string;
    image?: string;
    thumbnail?: string;
    metaTitle?: string;
    metaDescription?: string;
    metaKeywords?: string[];
    itemCount?: number;
    subcategoriesCount?: number;
    featured?: boolean;
    tagline?: string;
    badge?: string;
    startingPrice?: number;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    status?: "Active" | "Inactive";
    createdAt?: Date;
    updatedAt?: Date;
}
