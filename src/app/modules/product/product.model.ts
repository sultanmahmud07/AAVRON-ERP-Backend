import { model, Schema } from "mongoose";
import { IProduct, IProductColor, IProductVariant } from "./product.interface";

const productColorSchema = new Schema<IProductColor>(
    {
        name: { type: String, required: true, trim: true },
        hex: { type: String, required: true, trim: true },
        image: { type: String, trim: true },
    },
    { _id: false }
);

const productVariantSchema = new Schema<IProductVariant>(
    {
        optionName: { type: String, required: true, trim: true },
        sku: { type: String, trim: true },
        purchasePrice: { type: Number, default: 0, min: 0 },
        salePrice: { type: Number, default: 0, min: 0 },
        quantity: { type: Number, default: 0, min: 0 },
    },
    { _id: false }
);

const productSchema = new Schema<IProduct>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        subtitle: { type: String, trim: true },
        sku: { type: String, trim: true },
        barcode: { type: String, trim: true },
        model: { type: String, trim: true },
        description: { type: String },
        shortDescription: { type: String },
        price: { type: Number, required: true, min: 0 },
        purchasePrice: { type: Number, default: 0, min: 0 },
        compareAtPrice: { type: Number, min: 0 },
        category: { type: String, trim: true },
        categorySlug: { type: String, trim: true, lowercase: true },
        subcategory: { type: String, trim: true },
        subcategorySlug: { type: String, trim: true, lowercase: true },
        brand: { type: Schema.Types.ObjectId, ref: "Brand" },
        brandName: { type: String, trim: true },
        unit: { type: String, trim: true, default: "Piece" },
        warehouse: { type: Schema.Types.ObjectId, ref: "Warehouse" },
        warehouseName: { type: String, trim: true },
        warehouseSection: { type: String, trim: true },
        warehouseSubsection: { type: String, trim: true },
        images: { type: [String], default: [] },
        colors: { type: [productColorSchema], default: [] },
        sizes: { type: [String], default: [] },
        variants: { type: [productVariantSchema], default: [] },
        stock: { type: Number, required: true, default: 0, min: 0 },
        alertQuantity: { type: Number, default: 10, min: 0 },
        taxType: { type: String, trim: true, default: "None" },
        taxRate: { type: Number, default: 0, min: 0 },
        warrantyType: { type: String, trim: true },
        warrantyPeriod: { type: String, trim: true },
        expiryDate: { type: String, trim: true },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        status: { type: String, enum: ["Active", "Inactive", "Draft"], default: "Active" },
        rating: { type: Number, default: 0, min: 0, max: 5 },
        reviewCount: { type: Number, default: 0, min: 0 },
        tags: { type: [String], default: [] },
        details: { type: [String], default: [] },
        fabricCare: { type: [String], default: [] },
        isNew: { type: Boolean, default: false },
        isTrending: { type: Boolean, default: false },
        isBestSeller: { type: Boolean, default: false },
        isFeatured: { type: Boolean, default: false },
        // SEO Metadata
        metaTitle: { type: String, trim: true },
        metaDescription: { type: String, trim: true },
        metaKeywords: { type: [String], default: [] },
        focusKeyword: { type: String, trim: true },
        canonicalUrl: { type: String, trim: true },
        ogTitle: { type: String, trim: true },
        ogDescription: { type: String, trim: true },
        ogImage: { type: String, trim: true },
        imageAltText: { type: String, trim: true },
        noIndex: { type: Boolean, default: false },
        deleteImages: { type: [String], default: [] },
    },
    { timestamps: true, suppressReservedKeysWarning: true }
);

productSchema.index({ vendor: 1, branch: 1, slug: 1 }, { unique: true });
productSchema.index({ vendor: 1, branch: 1, status: 1 });
productSchema.index({ vendor: 1, categorySlug: 1 });
productSchema.index({ vendor: 1, brand: 1 });
productSchema.index({ categorySlug: 1 });
productSchema.index({ subcategorySlug: 1 });
productSchema.index({ isNew: 1 });
productSchema.index({ isTrending: 1 });
productSchema.index({ isBestSeller: 1 });
productSchema.index({ isFeatured: 1 });
productSchema.index({ price: 1 });

export const Product = model<IProduct>("Product", productSchema);
