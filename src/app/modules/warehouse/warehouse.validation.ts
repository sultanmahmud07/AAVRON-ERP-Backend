import { z } from "zod";

export const createWarehouseZodSchema = z.object({
    name: z.string().min(1, "Warehouse name is required").max(150),
    contactPerson: z.string().min(1, "Contact person is required").max(120),
    contactUser: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID").optional(),
    phone: z.string().max(40).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    address: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    capacity: z.coerce.number().min(0, "Capacity must be 0 or greater").default(0),
    used: z.coerce.number().min(0, "Used space must be 0 or greater").default(0),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});

export const updateWarehouseZodSchema = z.object({
    name: z.string().min(1).max(150).optional(),
    contactPerson: z.string().min(1).max(120).optional(),
    contactUser: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid user ID").optional().or(z.literal("")),
    phone: z.string().max(40).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    address: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    capacity: z.coerce.number().min(0, "Capacity must be 0 or greater").optional(),
    used: z.coerce.number().min(0, "Used space must be 0 or greater").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
});
