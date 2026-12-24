import { z } from "zod";
import { Role } from "../user/user.interface";

const modulePermissionZodSchema = z.object({
    view: z.boolean().default(false),
    create: z.boolean().default(false),
    edit: z.boolean().default(false),
    delete: z.boolean().default(false),
    export: z.boolean().default(false),
});

export const createRoleZodSchema = z.object({
    name: z.string().min(2, "Role name is required").max(80),
    slug: z.string().min(2).max(100).optional(),
    baseRole: z
        .enum([Role.ADMIN, Role.BRANCH_MANAGER, Role.STAFF])
        .default(Role.STAFF),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    description: z.string().max(400).optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
    permissions: z.record(z.string(), modulePermissionZodSchema).optional(),
});

export const updateRoleZodSchema = z.object({
    name: z.string().min(2).max(80).optional(),
    slug: z.string().min(2).max(100).optional(),
    baseRole: z.enum([Role.ADMIN, Role.BRANCH_MANAGER, Role.STAFF]).optional(),
    description: z.string().max(400).optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
    permissions: z.record(z.string(), modulePermissionZodSchema).optional(),
});
