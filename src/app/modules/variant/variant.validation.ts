import { z } from "zod";

export const createVariantZodSchema = z.object({
    name: z.string().min(1, "Name is required").max(100),
    slug: z.string().min(1).optional(),
    type: z.enum(["Attribute", "Unit"]).default("Attribute"),
    shortName: z.string().max(30).optional(),
    options: z.array(z.string()).default([]),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});

export const updateVariantZodSchema = z.object({
    name: z.string().min(1).max(100).optional(),
    slug: z.string().min(1).optional(),
    type: z.enum(["Attribute", "Unit"]).optional(),
    shortName: z.string().max(30).optional(),
    options: z.array(z.string()).optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});
