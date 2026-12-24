import { model, Schema } from "mongoose";
import { ISupplier } from "./supplier.interface";

const supplierSchema = new Schema<ISupplier>(
    {
        supplierCode: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        companyName: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        phone: { type: String, trim: true },
        country: { type: String, default: "Bangladesh", trim: true },
        city: { type: String, trim: true },
        address: { type: String, trim: true },
        logo: { type: String, trim: true },
        notes: { type: String, trim: true },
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

supplierSchema.index({ vendor: 1, supplierCode: 1 }, { unique: true });
supplierSchema.index({ vendor: 1, branch: 1, status: 1 });

export const Supplier = model<ISupplier>("Supplier", supplierSchema);
