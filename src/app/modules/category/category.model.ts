import { model, Schema } from "mongoose";
import { ICategory } from "./category.interface";

const categorySchema = new Schema<ICategory>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        description: { type: String },
        image: { type: String },
        thumbnail: { type: String },
        metaTitle: { type: String, trim: true },
        metaDescription: { type: String, trim: true },
        metaKeywords: [{ type: String, trim: true }],
        itemCount: { type: Number, default: 0 },
        featured: { type: Boolean, default: false },
        tagline: { type: String },
        badge: { type: String },
        startingPrice: { type: Number, default: 0 },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branch: { type: Schema.Types.ObjectId, ref: "Branch" },
        status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
    },
    {
        timestamps: true,
    }
);

categorySchema.index({ vendor: 1, branch: 1, slug: 1 }, { unique: true });
categorySchema.index({ vendor: 1, branch: 1, name: 1 }, { unique: true });
categorySchema.index({ vendor: 1, branch: 1, status: 1 });

export const Category = model<ICategory>("Category", categorySchema);