import { model, Schema } from "mongoose";
import { ISubcategory } from "./subcategory.interface";

const subcategorySchema = new Schema<ISubcategory>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        category: { type: Schema.Types.ObjectId, ref: "Category", required: true },
        description: { type: String, trim: true },
        image: { type: String, trim: true },
        metaTitle: { type: String, trim: true },
        metaDescription: { type: String, trim: true },
        metaKeywords: [{ type: String, trim: true }],
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

subcategorySchema.index({ vendor: 1, branch: 1, category: 1, slug: 1 }, { unique: true });
subcategorySchema.index({ vendor: 1, branch: 1, category: 1, name: 1 }, { unique: true });
subcategorySchema.index({ category: 1, status: 1 });

export const Subcategory = model<ISubcategory>("Subcategory", subcategorySchema);
