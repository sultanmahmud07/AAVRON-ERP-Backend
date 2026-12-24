import { z } from "zod";

export const createBrandZodSchema = z.object({
    name: z.string().min(1, "Brand name is required").max(120),
    slug: z.string().min(1).optional(),
    logo: z.string().optional(),
    description: z.string().max(1000).optional(),
    website: z.string().max(250).optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});

export const updateBrandZodSchema = z.object({
    name: z.string().min(1).max(120).optional(),
    slug: z.string().min(1).optional(),
    logo: z.string().optional(),
    description: z.string().max(1000).optional(),
    website: z.string().max(250).optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});
