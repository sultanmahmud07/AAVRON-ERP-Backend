import { Types } from "mongoose";
import { Role } from "../user/user.interface";

export type TPermissionAction = "view" | "create" | "edit" | "delete" | "export";

export interface IRoleModulePermission {
    view: boolean;
    create: boolean;
    edit: boolean;
    delete: boolean;
    export: boolean;
}

export interface IVendorRole {
    _id?: Types.ObjectId;
    name: string;
    slug: string;
    baseRole: Role;
    vendor?: Types.ObjectId;
    description?: string;
    status: "Active" | "Inactive";
    isSystem?: boolean;
    permissions: Record<string, IRoleModulePermission>;
    createdBy?: Types.ObjectId;
    isDeleted?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}
