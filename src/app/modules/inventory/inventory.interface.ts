import { Types } from "mongoose";

export const INVENTORY_MOVEMENT_TYPES = [
    "OPENING",
    "ADJUSTMENT_IN",
    "ADJUSTMENT_OUT",
    "TRANSFER_OUT",
    "TRANSFER_IN",
    "SALE",
    "ORDER_CANCEL",
    "PURCHASE",
    "DAMAGE",
    "RETURN",
] as const;

export type InventoryMovementType = (typeof INVENTORY_MOVEMENT_TYPES)[number];

export type InventoryReferenceType =
    | "MANUAL"
    | "TRANSFER"
    | "ORDER"
    | "PRODUCT"
    | "PURCHASE";

export interface IInventoryMovement {
    _id?: Types.ObjectId;
    movementCode: string;
    product: Types.ObjectId;
    productName: string;
    sku?: string;
    variantOptionName?: string;
    vendor: Types.ObjectId;
    branch?: Types.ObjectId;
    warehouse?: Types.ObjectId;
    warehouseName?: string;
    toWarehouse?: Types.ObjectId;
    toWarehouseName?: string;
    toBranch?: Types.ObjectId;
    type: InventoryMovementType;
    quantityDelta: number;
    previousStock: number;
    newStock: number;
    previousVariantQty?: number;
    newVariantQty?: number;
    unitCost: number;
    totalValue: number;
    referenceType: InventoryReferenceType;
    referenceId?: string;
    referenceNumber?: string;
    reason?: string;
    notes?: string;
    performedBy?: Types.ObjectId;
    performedByName?: string;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface IAdjustStockPayload {
    productId: string;
    action: "add" | "deduct" | "set";
    movementType?: InventoryMovementType;
    quantity: number;
    variantOptionName?: string;
    warehouseId?: string;
    unitCost?: number;
    reason?: string;
    notes?: string;
}

export interface ITransferStockPayload {
    productId: string;
    toBranchId?: string;
    toWarehouseId?: string;
    quantity?: number;
    variantOptionName?: string;
    relocateWarehouseOnly?: boolean;
    notes?: string;
}
