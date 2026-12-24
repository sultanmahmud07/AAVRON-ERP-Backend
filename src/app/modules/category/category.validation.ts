import { z } from "zod";

export const createCategorySchema = z.object({
    name: z.string().min(1, "Name is required"),
    slug: z.string().min(1).optional(),
    description: z.string().optional(),
    image: z.string().optional(),
    thumbnail: z.string().optional(),
    metaTitle: z.string().max(180).optional(),
    metaDescription: z.string().max(500).optional(),
    metaKeywords: z.union([z.array(z.string()), z.string()]).optional(),
    itemCount: z.number().optional(),
    featured: z.boolean().optional(),
    tagline: z.string().optional(),
    badge: z.string().optional(),
    startingPrice: z.number().optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});

export const updateCategorySchema = z.object({
    name: z.string().min(1).optional(),
    slug: z.string().min(1).optional(),
    description: z.string().optional(),
    image: z.string().optional(),
    thumbnail: z.string().optional(),
    metaTitle: z.string().max(180).optional(),
    metaDescription: z.string().max(500).optional(),
    metaKeywords: z.union([z.array(z.string()), z.string()]).optional(),
    itemCount: z.number().optional(),
    featured: z.boolean().optional(),
    tagline: z.string().optional(),
    badge: z.string().optional(),
    startingPrice: z.number().optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});
