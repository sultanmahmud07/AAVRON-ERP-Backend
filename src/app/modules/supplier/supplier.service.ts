/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import { deleteImageFromCLoudinary } from "../../config/cloudinary.config";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { supplierSearchableFields } from "./supplier.constant";
import { ISupplier } from "./supplier.interface";
import { Supplier } from "./supplier.model";

const generateSupplierCode = async (vendorId: Types.ObjectId) => {
    const count = await Supplier.countDocuments({ vendor: vendorId });
    const suffix = String(count + 1).padStart(4, "0");
    return `#SUP${suffix}`;
};

const resolveSupplierTenant = async (payload: Partial<ISupplier>, tenant?: ITenantScope) => {
    let vendorId = tenant?.isPlatformAdmin
        ? toObjectId(payload.vendor) || tenant?.vendorId
        : tenant?.vendorId || toObjectId(payload.vendor);
    const branchId = tenant?.branchId || toObjectId(payload.branch);

    if (branchId) {
        const branch = await Branch.findOne({ _id: branchId, isDeleted: { $ne: true } });
        if (!branch) {
            throw new AppError(httpStatus.NOT_FOUND, "Selected branch not found.");
        }
        if (vendorId && !branch.vendor.equals(vendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Selected branch does not belong to this company/vendor."
            );
        }
        vendorId = vendorId || branch.vendor;
    }

    if (!vendorId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor context is required to create a supplier."
        );
    }

    return { vendorId, branchId };
};

const createSupplier = async (payload: Partial<ISupplier>, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveSupplierTenant(payload, tenant);
    const email = payload.email?.trim().toLowerCase() || undefined;
    const phone = payload.phone?.trim() || undefined;

    if (email || phone) {
        const dupOr: Record<string, any>[] = [];
        if (email) dupOr.push({ email });
        if (phone) dupOr.push({ phone });
        const duplicate = await Supplier.findOne({
            vendor: vendorId,
            isDeleted: { $ne: true },
            $or: dupOr,
        });
        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "A supplier with this email or phone already exists for this company."
            );
        }
    }

    const supplierCode = await generateSupplierCode(vendorId);

    const created = await Supplier.create({
        ...payload,
        supplierCode,
        vendor: vendorId,
        ...(branchId ? { branch: branchId } : {}),
        ...(email ? { email } : { email: undefined }),
        ...(phone ? { phone } : { phone: undefined }),
    });

    return Supplier.findById(created._id)
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");
};

const getAllSuppliers = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const baseFilter: Record<string, any> = {
        isDeleted: { $ne: true },
        ...tenantFilter,
    };

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Supplier.find(baseFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode"),
        cleanQuery
    );

    const suppliersQuery = queryBuilder
        .search(supplierSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        suppliersQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const getSingleSupplier = async (id: string, tenant?: ITenantScope) => {
    const supplier = await Supplier.findOne({ _id: id, isDeleted: { $ne: true } })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");

    assertDocumentTenantAccess(supplier, tenant, "Supplier");
    return supplier;
};

const updateSupplier = async (
    id: string,
    payload: Partial<ISupplier>,
    tenant?: ITenantScope
) => {
    const existing = await Supplier.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Supplier");
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Supplier not found.");
    }

    const email = payload.email?.trim().toLowerCase();
    const phone = payload.phone?.trim();

    if (email || phone) {
        const dupOr: Record<string, any>[] = [];
        if (email) dupOr.push({ email });
        if (phone) dupOr.push({ phone });
        const duplicate = await Supplier.findOne({
            _id: { $ne: id },
            vendor: existing.vendor,
            isDeleted: { $ne: true },
            $or: dupOr,
        });
        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another supplier with this email or phone already exists for this company."
            );
        }
    }

    const updated = await Supplier.findByIdAndUpdate(
        id,
        {
            ...payload,
            ...(payload.email !== undefined ? { email: email || undefined } : {}),
            ...(payload.phone !== undefined ? { phone: phone || undefined } : {}),
        },
        { new: true, runValidators: true }
    )
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");

    if (payload.logo && existing.logo && payload.logo !== existing.logo) {
        await deleteImageFromCLoudinary(existing.logo);
    }

    return updated;
};

const deleteSupplier = async (id: string, tenant?: ITenantScope) => {
    const existing = await Supplier.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Supplier");
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Supplier not found.");
    }

    if (existing.logo) {
        await deleteImageFromCLoudinary(existing.logo);
    }

    await Supplier.findByIdAndUpdate(id, {
        isDeleted: true,
        status: "Inactive",
    });

    return null;
};

export const SupplierService = {
    createSupplier,
    getAllSuppliers,
    getSingleSupplier,
    updateSupplier,
    deleteSupplier,
};
