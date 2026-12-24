import { Types } from "mongoose";
import { IReview } from "../review/review.interface";

export interface IProductColor {
    name: string;
    hex: string;
    image?: string;
}

export interface IProductVariant {
    optionName: string;
    sku?: string;
    purchasePrice: number;
    salePrice: number;
    quantity: number;
}

export interface IProduct {
    _id?: Types.ObjectId;
    id?: string;
    slug: string;
    name: string;
    subtitle?: string;
    sku?: string;
    barcode?: string;
    model?: string;
    description?: string;
    shortDescription?: string;
    price: number;
    purchasePrice?: number;
    compareAtPrice?: number;
    category?: string;
    categorySlug?: string;
    subcategory?: string;
    subcategorySlug?: string;
    brand?: Types.ObjectId | string;
    brandName?: string;
    unit?: string;
    warehouse?: Types.ObjectId | string;
    warehouseName?: string;
    warehouseSection?: string;
    warehouseSubsection?: string;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    status?: "Active" | "Inactive" | "Draft";
    images: string[];
    colors?: IProductColor[];
    sizes?: string[];
    variants?: IProductVariant[];
    stock: number;
    alertQuantity?: number;
    taxType?: string;
    taxRate?: number;
    warrantyType?: string;
    warrantyPeriod?: string;
    expiryDate?: string;
    rating?: number;
    reviewCount?: number;
    tags?: string[];
    details?: string[];
    fabricCare?: string[];
    isNew?: boolean;
    isTrending?: boolean;
    isBestSeller?: boolean;
    isFeatured?: boolean;
    // SEO Metadata
    metaTitle?: string;
    metaDescription?: string;
    metaKeywords?: string[];
    focusKeyword?: string;
    canonicalUrl?: string;
    ogTitle?: string;
    ogDescription?: string;
    ogImage?: string;
    imageAltText?: string;
    noIndex?: boolean;
    deleteImages?: string[];
    reviews?: IReview[];
    ratingBreakdown?: Record<number, number>;
    createdAt?: Date;
    updatedAt?: Date;
}
