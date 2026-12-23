/* eslint-disable @typescript-eslint/no-explicit-any */
import { Request } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { Types } from "mongoose";
import AppError from "../errorHelpers/AppError";
import { Role } from "../modules/user/user.interface";

export interface ITenantInput {
    vendor?: string;
    branch?: string;
}

export interface ITenantScope {
    vendorId?: Types.ObjectId;
    branchId?: Types.ObjectId;
    allowedBranchIds?: Types.ObjectId[];
    isPlatformAdmin: boolean;
    role?: string;
    userId?: string;
}

export const isValidObjectId = (value?: unknown): value is string =>
    typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value.trim());

export const toObjectId = (value?: string | Types.ObjectId | null): Types.ObjectId | undefined => {
    if (!value) return undefined;
    if (value instanceof Types.ObjectId) return value;
    if (isValidObjectId(value)) return new Types.ObjectId(value.trim());
    return undefined;
};

export const extractTenantInput = (req: Request): ITenantInput => {
    const headerVendor = req.headers["x-vendor-id"];
    const headerBranch = req.headers["x-branch-id"];

    const queryVendor = req.query?.vendor || req.query?.vendorId;
    const queryBranch = req.query?.branch || req.query?.branchId;

    const bodyVendor = req.body?.vendor || req.body?.vendorId;
    const bodyBranch = req.body?.branch || req.body?.branchId;

    const rawVendor =
        (typeof bodyVendor === "string" && bodyVendor) ||
        (typeof queryVendor === "string" && queryVendor) ||
        (typeof headerVendor === "string" && headerVendor) ||
        undefined;

    const rawBranch =
        (typeof bodyBranch === "string" && bodyBranch) ||
        (typeof queryBranch === "string" && queryBranch) ||
        (typeof headerBranch === "string" && headerBranch) ||
        undefined;

    return {
        vendor: rawVendor?.trim() || undefined,
        branch: rawBranch?.trim() || undefined,
    };
};

export const isPlatformAdminRole = (role?: string): boolean =>
    role === Role.SUPER_ADMIN || role === Role.ADMIN;

export const isTenantManagerRole = (role?: string): boolean =>
    role === Role.VENDOR || role === Role.BRANCH_MANAGER || role === Role.STAFF;

/**
 * Resolves effective vendor & branch scope from authenticated user and explicit request params.
 * - SUPER_ADMIN / ADMIN: unrestricted; may filter or act within any explicit vendor/branch.
 * - VENDOR: locked to their own vendor; may choose any branch belonging to their vendor.
 * - BRANCH_MANAGER / STAFF: locked to their vendor and assigned branch(es).
 * - Public / USER: may pass explicit vendor/branch filters on storefront queries.
 */
export const resolveTenantScope = (
    user?: JwtPayload | null,
    explicit?: ITenantInput
): ITenantScope => {
    const role = user?.role as string | undefined;
    const userId = user?.userId ? String(user.userId) : undefined;
    const explicitVendor = toObjectId(explicit?.vendor);
    const explicitBranch = toObjectId(explicit?.branch);

    if (isPlatformAdminRole(role)) {
        return {
            vendorId: explicitVendor,
            branchId: explicitBranch,
            isPlatformAdmin: true,
            role,
            userId,
        };
    }

    if (role === Role.VENDOR) {
        const userVendorId = toObjectId(user?.vendor);
        if (!userVendorId) {
            return {
                vendorId: explicitVendor,
                branchId: explicitBranch,
                isPlatformAdmin: false,
                role,
                userId,
            };
        }

        if (explicitVendor && !explicitVendor.equals(userVendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "You cannot access or modify another vendor's resources."
            );
        }

        return {
            vendorId: userVendorId,
            branchId: explicitBranch || toObjectId(user?.branch),
            isPlatformAdmin: false,
            role,
            userId,
        };
    }

    if (role === Role.BRANCH_MANAGER || role === Role.STAFF) {
        const userVendorId = toObjectId(user?.vendor);
        const primaryBranchId = toObjectId(user?.branch);
        const assignedBranches = Array.isArray(user?.branches)
            ? user.branches.map((b: any) => toObjectId(b)).filter((b: any): b is Types.ObjectId => Boolean(b))
            : [];

        if (primaryBranchId && !assignedBranches.some((b) => b.equals(primaryBranchId))) {
            assignedBranches.push(primaryBranchId);
        }

        if (!userVendorId) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Your account is not assigned to a company/vendor."
            );
        }

        if (explicitVendor && !explicitVendor.equals(userVendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "You cannot access or modify another vendor's resources."
            );
        }

        let resolvedBranch = primaryBranchId || assignedBranches[0];
        if (explicitBranch) {
            const hasAccess = assignedBranches.some((b) => b.equals(explicitBranch));
            if (!hasAccess) {
                throw new AppError(
                    httpStatus.FORBIDDEN,
                    "You are not assigned to the requested branch."
                );
            }
            resolvedBranch = explicitBranch;
        }

        if (!resolvedBranch) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Your account is not assigned to any branch."
            );
        }

        return {
            vendorId: userVendorId,
            branchId: resolvedBranch,
            allowedBranchIds: assignedBranches,
            isPlatformAdmin: false,
            role,
            userId,
        };
    }

    // Guest or standard customer USER
    return {
        vendorId: explicitVendor,
        branchId: explicitBranch,
        isPlatformAdmin: false,
        role,
        userId,
    };
};

/**
 * Builds a Mongo filter object constrained by tenant scope (for dashboard/ERP endpoints).
 */
export const buildTenantMongoFilter = (
    scope?: ITenantScope,
    options?: { allowUnassignedBranchForVendor?: boolean }
): Record<string, any> => {
    const filter: Record<string, any> = {};
    if (!scope) return filter;

    if (scope.vendorId) {
        filter.vendor = scope.vendorId;
    }

    if (scope.branchId) {
        if (scope.role === Role.VENDOR && options?.allowUnassignedBranchForVendor) {
            filter.$or = [{ branch: scope.branchId }, { branch: { $exists: false } }, { branch: null }];
        } else {
            filter.branch = scope.branchId;
        }
    }

    return filter;
};

/**
 * Asserts that an existing document belongs to the caller's tenant scope.
 */
export const assertDocumentTenantAccess = (
    doc: { vendor?: Types.ObjectId | any; branch?: Types.ObjectId | any } | null,
    scope?: ITenantScope,
    resourceName = "Resource"
) => {
    if (!doc) {
        throw new AppError(httpStatus.NOT_FOUND, `${resourceName} not found.`);
    }
    if (!scope || scope.isPlatformAdmin) return;

    const docVendorId = toObjectId(doc.vendor?._id || doc.vendor);
    const docBranchId = toObjectId(doc.branch?._id || doc.branch);

    if (isTenantManagerRole(scope.role)) {
        if (!scope.vendorId || !docVendorId || !docVendorId.equals(scope.vendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                `You do not have permission to access this ${resourceName.toLowerCase()} from another vendor.`
            );
        }

        if (
            (scope.role === Role.BRANCH_MANAGER || scope.role === Role.STAFF) &&
            docBranchId
        ) {
            const allowed = scope.allowedBranchIds || (scope.branchId ? [scope.branchId] : []);
            if (!allowed.some((b) => b.equals(docBranchId))) {
                throw new AppError(
                    httpStatus.FORBIDDEN,
                    `You do not have permission to access this ${resourceName.toLowerCase()} from another branch.`
                );
            }
        }
    }
};
