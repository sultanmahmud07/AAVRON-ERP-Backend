/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    isPlatformAdminRole,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Role } from "../user/user.interface";
import { User } from "../user/user.model";
import { Vendor } from "../vendor/vendor.model";
import { branchSearchableFields } from "./branch.constant";
import { APPROVAL_STATUS, BRANCH_STATUS, IBranch } from "./branch.interface";
import { Branch } from "./branch.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const createBranch = async (payload: Partial<IBranch>, tenant?: ITenantScope) => {
    const resolvedVendorId = isPlatformAdminRole(tenant?.role)
        ? toObjectId(payload.vendor) || tenant?.vendorId
        : tenant?.vendorId || toObjectId(payload.vendor);

    if (!resolvedVendorId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor ID is required to create a branch."
        );
    }

    const vendor = await Vendor.findOne({ _id: resolvedVendorId, isDeleted: { $ne: true } });
    if (!vendor) {
        throw new AppError(httpStatus.NOT_FOUND, "Target company/vendor not found.");
    }

    const branchCode = (payload.branchCode || "").trim().toUpperCase();
    const branchName = (payload.branchName || "").trim();
    const slug = payload.slug
        ? slugify(payload.slug)
        : slugify(`${vendor.slug}-${branchName}-${branchCode}`);

    const duplicate = await Branch.findOne({
        vendor: vendor._id,
        isDeleted: { $ne: true },
        $or: [{ branchCode }, { slug }],
    });

    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            "A branch with this code or slug already exists for this company."
        );
    }

    let managerName = payload.managerName?.trim();
    const managerId = toObjectId(payload.manager);
    if (managerId) {
        const managerUser = await User.findById(managerId);
        if (!managerUser) {
            throw new AppError(httpStatus.NOT_FOUND, "Assigned manager user not found.");
        }
        managerName = managerName || managerUser.name;
    }

    if (payload.isMainBranch && tenant?.role === Role.SUPER_ADMIN) {
        await Branch.updateMany({ vendor: vendor._id }, { isMainBranch: false });
    }

    const isSuperAdmin = tenant?.role === Role.SUPER_ADMIN;
    const initialStatus = isSuperAdmin
        ? payload.status || BRANCH_STATUS.ACTIVE
        : BRANCH_STATUS.PENDING;
    const initialApprovalStatus = isSuperAdmin
        ? initialStatus === BRANCH_STATUS.PENDING
            ? APPROVAL_STATUS.PENDING
            : APPROVAL_STATUS.APPROVED
        : APPROVAL_STATUS.PENDING;

    const branch = await Branch.create({
        ...payload,
        vendor: vendor._id,
        branchName,
        branchCode,
        slug,
        shortName: payload.shortName?.trim() || branchName.slice(0, 20),
        manager: managerId,
        managerName,
        status: initialStatus,
        approvalStatus: initialApprovalStatus,
        requestedBy: toObjectId(tenant?.userId),
        ...(isSuperAdmin && initialApprovalStatus === APPROVAL_STATUS.APPROVED
            ? { approvedBy: toObjectId(tenant?.userId), approvedAt: new Date() }
            : {}),
    });

    if (managerId && initialStatus === BRANCH_STATUS.ACTIVE) {
        await User.findByIdAndUpdate(managerId, {
            $set: {
                vendor: vendor._id,
                branch: branch._id,
            },
            $addToSet: { branches: branch._id },
        });
    }

    return branch;
};

const getAllBranches = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const filter: Record<string, any> = { isDeleted: { $ne: true } };

    if (tenant?.vendorId) {
        filter.vendor = tenant.vendorId;
    } else if (query.vendor && /^[0-9a-fA-F]{24}$/.test(query.vendor)) {
        filter.vendor = new Types.ObjectId(query.vendor);
    }

    if (
        tenant &&
        !tenant.isPlatformAdmin &&
        (tenant.role === Role.BRANCH_MANAGER || tenant.role === Role.STAFF)
    ) {
        const allowed = tenant.allowedBranchIds || (tenant.branchId ? [tenant.branchId] : []);
        if (allowed.length > 0) {
            filter._id = { $in: allowed };
        }
    } else if (!tenant?.role || tenant.role === Role.USER) {
        filter.status = BRANCH_STATUS.ACTIVE;
    }

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Branch.find(filter)
            .populate("vendor", "name slug shortName businessType status")
            .populate("manager", "name email phone role")
            .populate("requestedBy", "name email role")
            .populate("approvedBy", "name email role"),
        cleanQuery
    );

    const branchesQuery = queryBuilder
        .search(branchSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([branchesQuery.build(), queryBuilder.getMeta()]);

    return { data, meta };
};

const getSingleBranch = async (id: string, tenant?: ITenantScope) => {
    const branch = await Branch.findOne({ _id: id, isDeleted: { $ne: true } })
        .populate("vendor", "name slug shortName businessType status")
        .populate("manager", "name email phone role");

    assertDocumentTenantAccess(branch, tenant, "Branch");
    return branch;
};

const updateBranch = async (
    id: string,
    payload: Partial<IBranch>,
    tenant?: ITenantScope
) => {
    const existing = await Branch.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Branch");

    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Branch not found.");
    }

    if (payload.branchCode || payload.slug || payload.branchName) {
        const nextCode = payload.branchCode
            ? payload.branchCode.trim().toUpperCase()
            : existing.branchCode;
        const nextSlug = payload.slug
            ? slugify(payload.slug)
            : payload.branchName
                ? slugify(`${existing.vendor.toString()}-${payload.branchName}-${nextCode}`)
                : existing.slug;

        const duplicate = await Branch.findOne({
            _id: { $ne: id },
            vendor: existing.vendor,
            isDeleted: { $ne: true },
            $or: [
                ...(payload.branchCode ? [{ branchCode: nextCode }] : []),
                ...(payload.slug ? [{ slug: nextSlug }] : []),
            ],
        });

        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another branch in this company already uses that code or slug."
            );
        }

        payload.branchCode = nextCode;
        if (payload.slug) payload.slug = nextSlug;
    }

    if (payload.isMainBranch) {
        await Branch.updateMany(
            { vendor: existing.vendor, _id: { $ne: existing._id } },
            { isMainBranch: false }
        );
    }

    const isSuperAdmin = tenant?.role === Role.SUPER_ADMIN;
    if (!isSuperAdmin) {
        // Non-Super Admin cannot approve a Pending or Rejected branch or modify approval metadata
        if (
            (existing.status === BRANCH_STATUS.PENDING ||
                existing.status === BRANCH_STATUS.REJECTED) &&
            payload.status &&
            payload.status !== existing.status
        ) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Only Super Admin can approve or change the approval status of a requested branch."
            );
        }
        if (payload.status === BRANCH_STATUS.PENDING || payload.status === BRANCH_STATUS.REJECTED) {
            delete payload.status;
        }
        delete payload.approvalStatus;
        delete payload.approvedBy;
        delete payload.approvedAt;
        delete payload.rejectionReason;
        delete payload.requestedBy;
    }

    const updated = await Branch.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true,
    })
        .populate("vendor", "name slug shortName businessType status")
        .populate("manager", "name email phone role")
        .populate("requestedBy", "name email role")
        .populate("approvedBy", "name email role");

    if (payload.manager && updated?.status === BRANCH_STATUS.ACTIVE) {
        const managerId = toObjectId(payload.manager);
        if (managerId) {
            await User.findByIdAndUpdate(managerId, {
                $set: { vendor: existing.vendor, branch: existing._id },
                $addToSet: { branches: existing._id },
            });
        }
    }

    return updated;
};

const approveBranch = async (
    id: string,
    payload: { status: BRANCH_STATUS.ACTIVE | BRANCH_STATUS.REJECTED; rejectionReason?: string },
    tenant?: ITenantScope
) => {
    if (tenant?.role !== Role.SUPER_ADMIN) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "Only Super Admin can approve or reject branch requests."
        );
    }

    const existing = await Branch.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Branch not found.");
    }

    const nextApprovalStatus =
        payload.status === BRANCH_STATUS.ACTIVE
            ? APPROVAL_STATUS.APPROVED
            : APPROVAL_STATUS.REJECTED;

    const updated = await Branch.findByIdAndUpdate(
        id,
        {
            status: payload.status,
            approvalStatus: nextApprovalStatus,
            approvedBy: toObjectId(tenant.userId),
            approvedAt: new Date(),
            rejectionReason:
                payload.status === BRANCH_STATUS.REJECTED
                    ? payload.rejectionReason?.trim() || "Rejected by Super Admin"
                    : undefined,
        },
        { new: true, runValidators: true }
    )
        .populate("vendor", "name slug shortName businessType status")
        .populate("manager", "name email phone role")
        .populate("requestedBy", "name email role")
        .populate("approvedBy", "name email role");

    if (payload.status === BRANCH_STATUS.ACTIVE && existing.manager) {
        await User.findByIdAndUpdate(existing.manager, {
            $set: { vendor: existing.vendor, branch: existing._id },
            $addToSet: { branches: existing._id },
        });
    }

    return updated;
};

const deleteBranch = async (id: string, tenant?: ITenantScope) => {
    const existing = await Branch.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Branch");

    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Branch not found.");
    }

    await Branch.findByIdAndUpdate(id, {
        isDeleted: true,
        status: "Inactive",
    });

    return null;
};

export const BranchService = {
    createBranch,
    getAllBranches,
    getSingleBranch,
    updateBranch,
    approveBranch,
    deleteBranch,
};
