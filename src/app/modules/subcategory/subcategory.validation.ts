import { z } from "zod";

export const createSubcategorySchema = z.object({
    name: z.string().min(1, "Subcategory name is required").max(120),
    slug: z.string().min(1).optional(),
    category: z.string().regex(/^[0-9a-fA-F]{24}$/, "Valid parent category ID is required"),
    description: z.string().max(1000).optional(),
    image: z.string().optional(),
    metaTitle: z.string().max(180).optional(),
    metaDescription: z.string().max(500).optional(),
    metaKeywords: z.union([z.array(z.string()), z.string()]).optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});

export const updateSubcategorySchema = z.object({
    name: z.string().min(1).max(120).optional(),
    slug: z.string().min(1).optional(),
    category: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid category ID").optional(),
    description: z.string().max(1000).optional(),
    image: z.string().optional(),
    metaTitle: z.string().max(180).optional(),
    metaDescription: z.string().max(500).optional(),
    metaKeywords: z.union([z.array(z.string()), z.string()]).optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});
