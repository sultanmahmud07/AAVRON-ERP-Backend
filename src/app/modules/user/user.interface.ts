import { Types } from "mongoose";
import { IRoleModulePermission } from "../role/role.interface";

export enum Role {
    SUPER_ADMIN = "SUPER_ADMIN",
    ADMIN = "ADMIN",
    VENDOR = "VENDOR",
    BRANCH_MANAGER = "BRANCH_MANAGER",
    STAFF = "STAFF",
    USER = "USER",
}

export interface IAuthProvider {
    provider: "google" | "credentials";  // "Google", "Credential"
    providerId: string;
}

export enum IsActive {
    ACTIVE = "ACTIVE",
    INACTIVE = "INACTIVE",
    BLOCKED = "BLOCKED"
}

export interface IUser {
    _id?: Types.ObjectId
    name: string;
    email: string;
    password?: string;
    phone?: string;
    picture?: string;
    address?: string;
    isDeleted?: string;
    isActive?: IsActive;
    isVerified?: boolean;
    role: Role;
    vendor?: Types.ObjectId;
    branch?: Types.ObjectId;
    branches?: Types.ObjectId[];
    customRole?: Types.ObjectId;
    department?: string;
    permissions?: Record<string, IRoleModulePermission>;
    auths: IAuthProvider[];
    bookings?: Types.ObjectId[];
    guides?: Types.ObjectId[];
    createdAt?: Date

}