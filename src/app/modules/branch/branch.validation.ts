import { z } from "zod";
import { BRANCH_STATUS } from "./branch.interface";

export const createBranchZodSchema = z.object({
    vendor: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid vendor ID").optional(),
    branchName: z.string().min(2, "Branch name is required").max(120),
    branchCode: z.string().min(2, "Branch code is required").max(40),
    slug: z.string().min(2).max(140).optional(),
    shortName: z.string().max(40).optional(),
    type: z.string().max(80).optional(),
    phone: z.string().max(30).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    address: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    manager: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid manager user ID").optional(),
    managerName: z.string().max(120).optional(),
    isMainBranch: z.boolean().optional(),
    status: z.nativeEnum(BRANCH_STATUS).optional(),
});

export const updateBranchZodSchema = z.object({
    branchName: z.string().min(2).max(120).optional(),
    branchCode: z.string().min(2).max(40).optional(),
    slug: z.string().min(2).max(140).optional(),
    shortName: z.string().max(40).optional(),
    type: z.string().max(80).optional(),
    phone: z.string().max(30).optional(),
    email: z.string().email("Invalid email").optional().or(z.literal("")),
    address: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    manager: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid manager user ID").nullable().optional(),
    managerName: z.string().max(120).optional(),
    isMainBranch: z.boolean().optional(),
    status: z.nativeEnum(BRANCH_STATUS).optional(),
});

export const approveBranchZodSchema = z.object({
    status: z.enum([BRANCH_STATUS.ACTIVE, BRANCH_STATUS.REJECTED]),
    rejectionReason: z.string().max(500).optional(),
});
