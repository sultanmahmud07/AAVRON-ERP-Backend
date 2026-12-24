import { model, Schema } from "mongoose";
import { IBrand } from "./brand.interface";

const brandSchema = new Schema<IBrand>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        logo: { type: String, trim: true },
        description: { type: String, trim: true },
        website: { type: String, trim: true },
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

brandSchema.index({ vendor: 1, branch: 1, slug: 1 }, { unique: true });
brandSchema.index({ vendor: 1, branch: 1, name: 1 }, { unique: true });
brandSchema.index({ vendor: 1, branch: 1, status: 1 });

export const Brand = model<IBrand>("Brand", brandSchema);
