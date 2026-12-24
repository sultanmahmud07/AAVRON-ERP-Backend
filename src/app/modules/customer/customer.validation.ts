import { z } from "zod";
import { CUSTOMER_SOURCE } from "./customer.interface";

export const createCustomerZodSchema = z.object({
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    name: z.string().min(2, "Customer name is required").max(120),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().max(30).optional().or(z.literal("")),
    address: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    country: z.string().max(100).optional(),
    source: z.nativeEnum(CUSTOMER_SOURCE).optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
    notes: z.string().max(500).optional(),
});

export const updateCustomerZodSchema = z.object({
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").nullable().optional(),
    name: z.string().min(2).max(120).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    phone: z.string().max(30).optional().or(z.literal("")),
    address: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    country: z.string().max(100).optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
    notes: z.string().max(500).optional(),
});
