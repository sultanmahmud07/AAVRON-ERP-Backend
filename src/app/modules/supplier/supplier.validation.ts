import { z } from "zod";

export const createSupplierZodSchema = z.object({
    name: z.string().min(2, "Supplier name is required").max(120),
    companyName: z.string().max(150).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().max(30).optional().or(z.literal("")),
    country: z.string().max(100).optional(),
    city: z.string().max(100).optional(),
    address: z.string().max(300).optional(),
    logo: z.string().optional(),
    notes: z.string().max(500).optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});

export const updateSupplierZodSchema = z.object({
    name: z.string().min(2).max(120).optional(),
    companyName: z.string().max(150).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().max(30).optional().or(z.literal("")),
    country: z.string().max(100).optional(),
    city: z.string().max(100).optional(),
    address: z.string().max(300).optional(),
    logo: z.string().optional(),
    notes: z.string().max(500).optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").nullable().optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});
