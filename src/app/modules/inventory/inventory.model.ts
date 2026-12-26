import { model, Schema } from "mongoose";
import { IInventoryMovement, INVENTORY_MOVEMENT_TYPES } from "./inventory.interface";

const inventoryMovementSchema = new Schema<IInventoryMovement>(
    {
        movementCode: { type: String, required: true, trim: true },
        product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
        productName: { type: String, required: true, trim: true },
        sku: { type: String, trim: true, default: "" },
        variantOptionName: { type: String, trim: true, default: "" },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        warehouse: { type: Schema.Types.ObjectId, ref: "Warehouse" },
        warehouseName: { type: String, trim: true, default: "" },
        toWarehouse: { type: Schema.Types.ObjectId, ref: "Warehouse" },
        toWarehouseName: { type: String, trim: true, default: "" },
        toBranch: { type: Schema.Types.ObjectId, ref: "Branch" },
        type: {
            type: String,
            enum: INVENTORY_MOVEMENT_TYPES,
            required: true,
        },
        quantityDelta: { type: Number, required: true },
        previousStock: { type: Number, required: true, min: 0 },
        newStock: { type: Number, required: true, min: 0 },
        previousVariantQty: { type: Number },
        newVariantQty: { type: Number },
        unitCost: { type: Number, default: 0, min: 0 },
        totalValue: { type: Number, default: 0, min: 0 },
        referenceType: {
            type: String,
            enum: ["MANUAL", "TRANSFER", "ORDER", "PRODUCT", "PURCHASE"],
            default: "MANUAL",
        },
        referenceId: { type: String, trim: true, default: "" },
        referenceNumber: { type: String, trim: true, default: "" },
        reason: { type: String, trim: true, default: "" },
        notes: { type: String, trim: true, default: "" },
        performedBy: { type: Schema.Types.ObjectId, ref: "User" },
        performedByName: { type: String, trim: true, default: "System" },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

inventoryMovementSchema.index({ vendor: 1, branch: 1, createdAt: -1 });
inventoryMovementSchema.index({ product: 1, createdAt: -1 });
inventoryMovementSchema.index({ vendor: 1, movementCode: 1 });

export const InventoryMovement = model<IInventoryMovement>(
    "InventoryMovement",
    inventoryMovementSchema
);
