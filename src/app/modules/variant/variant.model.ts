import { model, Schema } from "mongoose";
import { IVariant } from "./variant.interface";

const variantSchema = new Schema<IVariant>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        type: {
            type: String,
            enum: ["Attribute", "Unit", "Specification", "FabricCare"],
            default: "Attribute",
        },
        shortName: { type: String, trim: true },
        options: [{ type: String, trim: true }],
        isFavorite: { type: Boolean, default: false },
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

variantSchema.index({ vendor: 1, branch: 1, type: 1, slug: 1 }, { unique: true });
variantSchema.index({ vendor: 1, branch: 1, type: 1, name: 1 }, { unique: true });
variantSchema.index({ vendor: 1, branch: 1, status: 1 });

export const Variant = model<IVariant>("Variant", variantSchema);
