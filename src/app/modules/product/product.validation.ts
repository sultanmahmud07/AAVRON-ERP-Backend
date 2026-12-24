import { z } from "zod";

const productColorSchema = z.object({
    name: z.string().min(1, "Color name is required"),
    hex: z.string().min(1, "Color hex is required"),
    image: z.string().optional(),
});

const productVariantSchema = z.object({
    optionName: z.string().min(1, "Variant option name is required"),
    sku: z.string().optional(),
    purchasePrice: z.coerce.number().min(0).default(0),
    salePrice: z.coerce.number().min(0).default(0),
    quantity: z.coerce.number().min(0).default(0),
});

const optionalObjectId = z
    .string()
    .regex(/^[0-9a-fA-F]{24}$/, "Invalid ID")
    .optional()
    .or(z.literal(""));

export const createProductZodSchema = z.object({
    name: z.string().min(1, "Product name is required").max(200),
    slug: z.string().min(1).optional(),
    subtitle: z.string().optional(),
    sku: z.string().optional(),
    barcode: z.string().optional(),
    model: z.string().optional(),
    description: z.string().optional(),
    shortDescription: z.string().optional(),
    price: z.coerce.number().min(0, "Price must be >= 0"),
    purchasePrice: z.coerce.number().min(0).optional(),
    compareAtPrice: z.coerce.number().min(0).optional(),
    category: z.string().optional(),
    categorySlug: z.string().optional(),
    subcategory: z.string().optional(),
    subcategorySlug: z.string().optional(),
    brand: optionalObjectId,
    brandName: z.string().optional(),
    unit: z.string().optional(),
    warehouse: optionalObjectId,
    warehouseName: z.string().optional(),
    warehouseSection: z.string().optional(),
    warehouseSubsection: z.string().optional(),
    vendor: optionalObjectId,
    branch: optionalObjectId,
    status: z.enum(["Active", "Inactive", "Draft"]).optional(),
    images: z.array(z.string()).optional(),
    colors: z.array(productColorSchema).optional(),
    sizes: z.array(z.string()).optional(),
    variants: z.array(productVariantSchema).optional(),
    stock: z.coerce.number().min(0, "Stock must be >= 0").default(0),
    alertQuantity: z.coerce.number().min(0).optional(),
    taxType: z.string().optional(),
    taxRate: z.coerce.number().min(0).optional(),
    warrantyType: z.string().optional(),
    warrantyPeriod: z.string().optional(),
    expiryDate: z.string().optional(),
    rating: z.coerce.number().min(0).max(5).optional(),
    reviewCount: z.coerce.number().min(0).optional(),
    tags: z.array(z.string()).optional(),
    details: z.array(z.string()).optional(),
    fabricCare: z.array(z.string()).optional(),
    isNew: z.boolean().optional(),
    isTrending: z.boolean().optional(),
    isBestSeller: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
    metaTitle: z.string().max(160).optional(),
    metaDescription: z.string().max(320).optional(),
    metaKeywords: z.array(z.string()).optional(),
    focusKeyword: z.string().max(120).optional(),
    canonicalUrl: z.string().max(500).optional(),
    ogTitle: z.string().max(160).optional(),
    ogDescription: z.string().max(320).optional(),
    ogImage: z.string().max(500).optional(),
    imageAltText: z.string().max(200).optional(),
    noIndex: z.boolean().optional(),
    deleteImages: z.array(z.string()).optional(),
    imageOrder: z.array(z.string()).optional(),
});

export const updateProductZodSchema = createProductZodSchema.partial();
