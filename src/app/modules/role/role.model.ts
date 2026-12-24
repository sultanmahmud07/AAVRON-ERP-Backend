import { model, Schema } from "mongoose";
import { Role } from "../user/user.interface";
import { IVendorRole } from "./role.interface";

const vendorRoleSchema = new Schema<IVendorRole>(
    {
        name: { type: String, required: true, trim: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        baseRole: {
            type: String,
            enum: [Role.ADMIN, Role.BRANCH_MANAGER, Role.STAFF, Role.VENDOR],
            default: Role.STAFF,
        },
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor" },
        description: { type: String, trim: true },
        status: {
            type: String,
            enum: ["Active", "Inactive"],
            default: "Active",
        },
        isSystem: { type: Boolean, default: false },
        permissions: { type: Schema.Types.Mixed, default: {} },
        createdBy: { type: Schema.Types.ObjectId, ref: "User" },
        isDeleted: { type: Boolean, default: false },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

vendorRoleSchema.index({ vendor: 1, slug: 1 }, { unique: true });
vendorRoleSchema.index({ vendor: 1, name: 1 }, { unique: true });
vendorRoleSchema.index({ vendor: 1, status: 1 });

export const VendorRole = model<IVendorRole>("VendorRole", vendorRoleSchema);
