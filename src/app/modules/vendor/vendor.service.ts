/* eslint-disable @typescript-eslint/no-explicit-any */
import bcryptjs from "bcryptjs";
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import { deleteImageFromCLoudinary } from "../../config/cloudinary.config";
import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import { ITenantScope, toObjectId } from "../../utils/tenantScope";
import { APPROVAL_STATUS, BRANCH_STATUS } from "../branch/branch.interface";
import { Branch } from "../branch/branch.model";
import { IsActive, Role } from "../user/user.interface";
import { User } from "../user/user.model";
import { vendorSearchableFields } from "./vendor.constant";
import { IVendor, VENDOR_STATUS } from "./vendor.interface";
import { Vendor } from "./vendor.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const createVendor = async (payload: any, userId: string, role?: string) => {
    if (role !== Role.SUPER_ADMIN) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "Only Super Admin can create a new company/vendor."
        );
    }

    const slug = payload.slug ? slugify(payload.slug) : slugify(payload.name);
    if (!slug) {
        throw new AppError(httpStatus.BAD_REQUEST, "Valid vendor name/slug is required.");
    }

    const duplicate = await Vendor.findOne({
        isDeleted: { $ne: true },
        $or: [{ name: payload.name.trim() }, { slug }],
    });

    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            "A company/vendor with this name or slug already exists."
        );
    }

    const vendorStatus = payload.status || VENDOR_STATUS.ACTIVE;

    const session = await Vendor.startSession();
    session.startTransaction();

    try {
        let ownerObjectId: Types.ObjectId | undefined;
        let ownerUser = null as any;

        if (payload.owner) {
            ownerObjectId = toObjectId(payload.owner);
            if (!ownerObjectId) {
                throw new AppError(httpStatus.BAD_REQUEST, "Invalid vendor owner user ID.");
            }
            ownerUser = await User.findById(ownerObjectId).session(session);
            if (!ownerUser) {
                throw new AppError(httpStatus.NOT_FOUND, "Vendor owner user not found.");
            }
        } else if (payload.ownerEmail) {
            const normalizedOwnerEmail = payload.ownerEmail.toLowerCase().trim();
            ownerUser = await User.findOne({ email: normalizedOwnerEmail }).session(session);
            if (!ownerUser) {
                if (!payload.ownerPassword || !payload.ownerName) {
                    throw new AppError(
                        httpStatus.BAD_REQUEST,
                        "Owner name and password are required to create a new vendor owner account."
                    );
                }
                const hashedPassword = await bcryptjs.hash(
                    payload.ownerPassword,
                    Number(envVars.BCRYPT_SALT_ROUND || 10)
                );
                const [createdOwner] = await User.create(
                    [
                        {
                            name: payload.ownerName.trim(),
                            email: normalizedOwnerEmail,
                            password: hashedPassword,
                            phone: payload.ownerPhone?.trim() || payload.phone?.trim(),
                            role: Role.VENDOR,
                            isVerified: true,
                            isActive: IsActive.ACTIVE,
                            auths: [
                                {
                                    provider: "credentials",
                                    providerId: normalizedOwnerEmail,
                                },
                            ],
                        },
                    ],
                    { session }
                );
                ownerUser = createdOwner;
            }
            ownerObjectId = ownerUser._id;
        } else {
            ownerObjectId = toObjectId(userId);
            if (!ownerObjectId) {
                throw new AppError(httpStatus.BAD_REQUEST, "Valid vendor owner user ID is required.");
            }
            ownerUser = await User.findById(ownerObjectId).session(session);
            if (!ownerUser) {
                throw new AppError(httpStatus.NOT_FOUND, "Vendor owner user not found.");
            }
        }

        const [vendor] = await Vendor.create(
            [
                {
                    name: payload.name.trim(),
                    slug,
                    shortName: payload.shortName?.trim() || payload.name.trim().slice(0, 20),
                    businessType: payload.businessType || "Main Enterprise",
                    tagline: payload.tagline,
                    description: payload.description,
                    logo: payload.logo,
                    banner: payload.banner,
                    iconBg: payload.iconBg || "#a855f7",
                    email: payload.email.toLowerCase().trim(),
                    phone: payload.phone.trim(),
                    address: payload.address,
                    website: payload.website,
                    owner: ownerObjectId,
                    status: vendorStatus,
                    commissionRate: payload.commissionRate ?? 0,
                    settings: payload.settings || {},
                },
            ],
            { session }
        );

        let defaultBranch = null;
        if (payload.createDefaultBranch !== false) {
            const branchName = payload.defaultBranchName?.trim() || `${vendor.name} - Main Branch`;
            const branchCode = (payload.defaultBranchCode?.trim() || "MAIN-001").toUpperCase();
            const branchSlug = slugify(`${vendor.slug}-${branchCode}`);

            const [createdBranch] = await Branch.create(
                [
                    {
                        vendor: vendor._id,
                        branchName,
                        branchCode,
                        slug: branchSlug,
                        shortName: "Main",
                        type: vendor.businessType || "Main Enterprise",
                        phone: vendor.phone,
                        email: vendor.email,
                        address: vendor.address,
                        manager: ownerObjectId,
                        managerName: ownerUser.name,
                        isMainBranch: true,
                        status: BRANCH_STATUS.ACTIVE,
                        approvalStatus: APPROVAL_STATUS.APPROVED,
                        approvedBy: toObjectId(userId),
                        approvedAt: new Date(),
                    },
                ],
                { session }
            );
            defaultBranch = createdBranch;
        }

        const userUpdate: Record<string, any> = {
            vendor: vendor._id,
        };
        if (defaultBranch) {
            userUpdate.branch = defaultBranch._id;
            userUpdate.$addToSet = { branches: defaultBranch._id };
        }
        if (ownerUser.role === Role.USER) {
            userUpdate.role = Role.VENDOR;
        }

        const { $addToSet, ...setFields } = userUpdate;
        await User.findByIdAndUpdate(
            ownerObjectId,
            $addToSet ? { $set: setFields, $addToSet } : { $set: setFields },
            { session }
        );

        await session.commitTransaction();
        session.endSession();

        return {
            vendor,
            defaultBranch,
        };
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        throw error;
    }
};

const getAllVendors = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const baseFilter: Record<string, any> = { isDeleted: { $ne: true } };

    if (tenant && !tenant.isPlatformAdmin) {
        if (tenant.role === Role.VENDOR || tenant.role === Role.BRANCH_MANAGER || tenant.role === Role.STAFF) {
            if (tenant.vendorId) {
                baseFilter._id = tenant.vendorId;
            }
        } else {
            // Public / customer storefront listing only shows ACTIVE vendors
            baseFilter.status = VENDOR_STATUS.ACTIVE;
        }
    } else if (!tenant?.role) {
        baseFilter.status = VENDOR_STATUS.ACTIVE;
    }

    const queryBuilder = new QueryBuilder(
        Vendor.find(baseFilter).populate("owner", "name email phone role"),
        query
    );

    const vendorsQuery = queryBuilder
        .search(vendorSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([vendorsQuery.build(), queryBuilder.getMeta()]);

    return { data, meta };
};

const getSingleVendor = async (idOrSlug: string, tenant?: ITenantScope) => {
    const isId = /^[0-9a-fA-F]{24}$/.test(idOrSlug);
    const filter: Record<string, any> = {
        isDeleted: { $ne: true },
        ...(isId ? { _id: new Types.ObjectId(idOrSlug) } : { slug: idOrSlug.toLowerCase() }),
    };

    const vendor = await Vendor.findOne(filter).populate("owner", "name email phone role");
    if (!vendor) {
        throw new AppError(httpStatus.NOT_FOUND, "Company/Vendor not found.");
    }

    if (
        tenant &&
        !tenant.isPlatformAdmin &&
        (tenant.role === Role.VENDOR || tenant.role === Role.BRANCH_MANAGER || tenant.role === Role.STAFF) &&
        tenant.vendorId &&
        !tenant.vendorId.equals(vendor._id)
    ) {
        throw new AppError(httpStatus.FORBIDDEN, "You are not allowed to access another vendor.");
    }

    const branches = await Branch.find({
        vendor: vendor._id,
        isDeleted: { $ne: true },
    }).sort({ isMainBranch: -1, createdAt: 1 });

    return {
        ...vendor.toObject(),
        branches,
    };
};

const getMyVendor = async (userId: string) => {
    const user = await User.findById(userId);
    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found.");
    }

    const vendor = user.vendor
        ? await Vendor.findOne({ _id: user.vendor, isDeleted: { $ne: true } })
        : await Vendor.findOne({ owner: user._id, isDeleted: { $ne: true } });

    if (!vendor) {
        throw new AppError(httpStatus.NOT_FOUND, "No company/vendor profile linked to this account.");
    }

    const branchQuery: Record<string, any> = { vendor: vendor._id, isDeleted: { $ne: true } };
    if (user.role === Role.BRANCH_MANAGER || user.role === Role.STAFF) {
        const allowed = [...(user.branches || [])];
        if (user.branch) allowed.push(user.branch);
        if (allowed.length > 0) {
            branchQuery._id = { $in: allowed };
        }
    }

    const branches = await Branch.find(branchQuery).sort({ isMainBranch: -1, createdAt: 1 });

    return {
        vendor,
        branches,
        activeBranchId: user.branch || branches[0]?._id || null,
    };
};

const updateVendor = async (
    id: string,
    payload: Partial<IVendor>,
    tenant?: ITenantScope
) => {
    const existing = await Vendor.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Company/Vendor not found.");
    }

    if (tenant && !tenant.isPlatformAdmin) {
        const isOwner = tenant.userId && existing.owner?.toString() === tenant.userId;
        const isSameVendor = tenant.vendorId && tenant.vendorId.equals(existing._id);
        if (!isOwner && !isSameVendor) {
            throw new AppError(httpStatus.FORBIDDEN, "You can only update your own company/vendor.");
        }
        // Vendors cannot self-modify commissionRate or reactivate a suspended account
        delete payload.commissionRate;
        if (existing.status === VENDOR_STATUS.SUSPENDED) {
            delete payload.status;
        }
    }

    if (payload.name || payload.slug) {
        const nextSlug = payload.slug ? slugify(payload.slug) : slugify(payload.name || existing.name);
        const duplicate = await Vendor.findOne({
            _id: { $ne: id },
            isDeleted: { $ne: true },
            $or: [
                ...(payload.name ? [{ name: payload.name.trim() }] : []),
                { slug: nextSlug },
            ],
        });
        if (duplicate) {
            throw new AppError(httpStatus.CONFLICT, "Another vendor already uses this name or slug.");
        }
        payload.slug = nextSlug;
    }

    const updated = await Vendor.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true,
    });

    if (payload.logo && existing.logo && payload.logo !== existing.logo) {
        await deleteImageFromCLoudinary(existing.logo);
    }

    return updated;
};

const updateVendorStatus = async (id: string, status: VENDOR_STATUS) => {
    const updated = await Vendor.findOneAndUpdate(
        { _id: id, isDeleted: { $ne: true } },
        { status },
        { new: true, runValidators: true }
    );

    if (!updated) {
        throw new AppError(httpStatus.NOT_FOUND, "Company/Vendor not found.");
    }

    return updated;
};

const deleteVendor = async (id: string) => {
    const existing = await Vendor.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Company/Vendor not found.");
    }

    await Vendor.findByIdAndUpdate(id, {
        isDeleted: true,
        status: VENDOR_STATUS.INACTIVE,
    });
    await Branch.updateMany(
        { vendor: existing._id },
        { isDeleted: true, status: BRANCH_STATUS.INACTIVE }
    );

    return null;
};

export const VendorService = {
    createVendor,
    getAllVendors,
    getSingleVendor,
    getMyVendor,
    updateVendor,
    updateVendorStatus,
    deleteVendor,
};
