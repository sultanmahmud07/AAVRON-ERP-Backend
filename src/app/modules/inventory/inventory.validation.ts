import { z } from "zod";
import { INVENTORY_MOVEMENT_TYPES } from "./inventory.interface";

export const adjustStockZodSchema = z.object({
    productId: z.string().min(1, "Product is required"),
    action: z.enum(["add", "deduct", "set"]).default("add"),
    movementType: z.enum(INVENTORY_MOVEMENT_TYPES).optional(),
    quantity: z.coerce
        .number()
        .int("Quantity must be a whole number")
        .min(0, "Quantity cannot be negative"),
    variantOptionName: z.string().trim().optional(),
    warehouseId: z.string().trim().optional(),
    unitCost: z.coerce.number().min(0).optional(),
    reason: z.string().trim().max(160).optional(),
    notes: z.string().trim().max(500).optional(),
});

export const transferStockZodSchema = z.object({
    productId: z.string().min(1, "Source product is required"),
    toBranchId: z.string().trim().optional(),
    toWarehouseId: z.string().trim().optional(),
    quantity: z.coerce
        .number()
        .int("Transfer quantity must be a whole number")
        .min(1, "Transfer quantity must be at least 1")
        .optional(),
    variantOptionName: z.string().trim().optional(),
    relocateWarehouseOnly: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
});
