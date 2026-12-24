import { Types } from "mongoose";
import { IReview } from "../review/review.interface";

export interface IProductColor {
    name: string;
    hex: string;
}

export interface IProduct {
    id?: string;
    slug: string;
    name: string;
    subtitle?: string;
    sku?: string;
    description?: string;
    shortDescription?: string;
    price: number;
    compareAtPrice?: number;
    category?: string;
    categorySlug?: string;
    subcategory?: string;
    subcategorySlug?: string;
    brand?: Types.ObjectId | string;
    brandName?: string;
    unit?: string;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    status?: "Active" | "Inactive";
    images: string[];
    colors?: IProductColor[];
    sizes?: string[];
    stock: number;
    rating?: number;
    reviewCount?: number;
    tags?: string[];
    details?: string[];
    fabricCare?: string[];
    isNew?: boolean;
    isTrending?: boolean;
    isBestSeller?: boolean;
    isFeatured?: boolean;
    deleteImages?: string[];
    reviews?: IReview[];
    ratingBreakdown?: Record<number, number>;
    createdAt?: Date;
    updatedAt?: Date;
}
