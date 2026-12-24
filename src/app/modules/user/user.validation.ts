import z from "zod";
import { IsActive, Role } from "./user.interface";

export const createUserZodSchema = z.object({
    name: z
        .string({ invalid_type_error: "Name must be string" })
        .min(2, { message: "Name must be at least 2 characters long." })
        .max(50, { message: "Name cannot exceed 50 characters." }),
    email: z
        .string({ invalid_type_error: "Email must be string" })
        .email({ message: "Invalid email address format." })
        .min(5, { message: "Email must be at least 5 characters long." })
        .max(100, { message: "Email cannot exceed 100 characters." }),
    password: z
        .string({ invalid_type_error: "Password must be string" })
        .min(8, { message: "Password must be at least 8 characters long." })
        .regex(/^(?=.*[A-Z])/, {
            message: "Password must contain at least 1 uppercase letter.",
        })
        .regex(/^(?=.*[!@#$%^&*])/, {
            message: "Password must contain at least 1 special character.",
        })
        .regex(/^(?=.*\d)/, {
            message: "Password must contain at least 1 number.",
        }),
    phone: z
        .string({ invalid_type_error: "Phone Number must be string" })
        .regex(/^(?:\+8801\d{9}|01\d{9})$/, {
            message: "Phone number must be valid for Bangladesh. Format: +8801XXXXXXXXX or 01XXXXXXXXX",
        })
        .optional(),
    address: z
        .string({ invalid_type_error: "Address must be string" })
        .max(200, { message: "Address cannot exceed 200 characters." })
        .optional(),
    role: z
        .enum(Object.values(Role) as [string, ...string[]])
        .optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    branches: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID")).optional()
})
export const updateUserZodSchema = z.object({
    name: z
        .string({ invalid_type_error: "Name must be string" })
        .min(2, { message: "Name must be at least 2 characters long." })
        .max(50, { message: "Name cannot exceed 50 characters." }).optional(),
    phone: z
        .string({ invalid_type_error: "Phone Number must be string" })
        .regex(/^(?:\+8801\d{9}|01\d{9})$/, {
            message: "Phone number must be valid for Bangladesh. Format: +8801XXXXXXXXX or 01XXXXXXXXX",
        })
        .optional(),
    role: z
        .enum(Object.values(Role) as [string, ...string[]])
        .optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").nullable().optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").nullable().optional(),
    branches: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID")).optional(),
    isActive: z
        .enum(Object.values(IsActive) as [string])
        .optional(),
    isDeleted: z
        .boolean({ invalid_type_error: "isDeleted must be true or false" })
        .optional(),
    isVerified: z
        .boolean({ invalid_type_error: "isVerified must be true or false" })
        .optional(),
    customRole: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid role ID").nullable().optional(),
    department: z.string().max(100).optional(),
    permissions: z.record(z.string(), z.any()).optional(),
    address: z
        .string({ invalid_type_error: "Address must be string" })
        .max(200, { message: "Address cannot exceed 200 characters." })
        .optional()
})

export const createTeamMemberZodSchema = z.object({
    name: z
        .string({ invalid_type_error: "Name must be string" })
        .min(2, { message: "Name must be at least 2 characters long." })
        .max(80, { message: "Name cannot exceed 80 characters." }),
    email: z
        .string({ invalid_type_error: "Email must be string" })
        .email({ message: "Invalid email address format." }),
    password: z
        .string({ invalid_type_error: "Password must be string" })
        .min(6, { message: "Password must be at least 6 characters long." }),
    phone: z.string().max(30).optional(),
    address: z.string().max(200).optional(),
    department: z.string().max(100).optional(),
    role: z
        .enum([Role.ADMIN, Role.BRANCH_MANAGER, Role.STAFF, Role.USER])
        .optional(),
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branch: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID").optional(),
    branches: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid branch ID")).optional(),
    customRole: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid role ID").optional(),
    permissions: z.record(z.string(), z.any()).optional(),
    isActive: z.enum(Object.values(IsActive) as [string, ...string[]]).optional(),
})