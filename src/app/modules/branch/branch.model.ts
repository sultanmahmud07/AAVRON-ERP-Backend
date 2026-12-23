import { model, Schema } from "mongoose";
import { APPROVAL_STATUS, BRANCH_STATUS, IBranch } from "./branch.interface";

const branchSchema = new Schema<IBranch>(
    {
        vendor: { type: Schema.Types.ObjectId, ref: "Vendor", required: true },
        branchName: { type: String, required: true, trim: true },
        branchCode: { type: String, required: true, trim: true, uppercase: true },
        slug: { type: String, required: true, trim: true, lowercase: true },
        shortName: { type: String, trim: true },
        type: { type: String, default: "Branch Office", trim: true },
        phone: { type: String, trim: true },
        email: { type: String, trim: true, lowercase: true },
        address: { type: String, trim: true },
        city: { type: String, trim: true },
        manager: { type: Schema.Types.ObjectId, ref: "User" },
        managerName: { type: String, trim: true },
        isMainBranch: { type: Boolean, default: false },
        status: {
            type: String,
            enum: Object.values(BRANCH_STATUS),
            default: BRANCH_STATUS.PENDING,
        },
        approvalStatus: {
            type: String,
            enum: Object.values(APPROVAL_STATUS),
            default: APPROVAL_STATUS.PENDING,
        },
        requestedBy: { type: Schema.Types.ObjectId, ref: "User" },
        approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
        approvedAt: { type: Date },
        rejectionReason: { type: String, trim: true },
        isDeleted: { type: Boolean, default: false },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

branchSchema.index({ vendor: 1, branchCode: 1 }, { unique: true });
branchSchema.index({ vendor: 1, slug: 1 }, { unique: true });
branchSchema.index({ vendor: 1, status: 1 });

export const Branch = model<IBranch>("Branch", branchSchema);
