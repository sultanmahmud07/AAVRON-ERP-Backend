import { Types } from "mongoose";

export enum BRANCH_STATUS {
    PENDING = "Pending",
    ACTIVE = "Active",
    INACTIVE = "Inactive",
    REJECTED = "Rejected",
}

export enum APPROVAL_STATUS {
    PENDING = "Pending",
    APPROVED = "Approved",
    REJECTED = "Rejected",
}

export interface IBranch {
    _id?: Types.ObjectId;
    vendor: Types.ObjectId;
    branchName: string;
    branchCode: string;
    slug: string;
    shortName?: string;
    type?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    manager?: Types.ObjectId;
    managerName?: string;
    isMainBranch?: boolean;
    status: BRANCH_STATUS;
    approvalStatus?: APPROVAL_STATUS;
    requestedBy?: Types.ObjectId;
    approvedBy?: Types.ObjectId;
    approvedAt?: Date;
    rejectionReason?: string;
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
