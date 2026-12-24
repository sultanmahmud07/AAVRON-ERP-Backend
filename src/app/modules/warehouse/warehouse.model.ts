import { model, Schema } from "mongoose";
import { IWarehouse } from "./warehouse.interface";

const warehouseSchema = new Schema<IWarehouse>(
    {
        warehouseCode: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        contactPerson: { type: String, required: true, trim: true },
        contactUser: { type: Schema.Types.ObjectId, ref: "User" },
        phone: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        address: { type: String, trim: true },
        city: { type: String, trim: true },
        capacity: { type: Number, default: 0, min: 0 },
        used: { type: Number, default: 0, min: 0 },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
        isDeleted: { type: Boolean, default: false },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

warehouseSchema.index({ vendor: 1, warehouseCode: 1 }, { unique: true });
warehouseSchema.index({ vendor: 1, branch: 1, status: 1 });

export const Warehouse = model<IWarehouse>("Warehouse", warehouseSchema);
