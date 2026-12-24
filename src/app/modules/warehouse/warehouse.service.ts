/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { warehouseSearchableFields } from "./warehouse.constant";
import { IWarehouse } from "./warehouse.interface";
import { Warehouse } from "./warehouse.model";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const generateWarehouseCode = async (vendorId: Types.ObjectId) => {
    const count = await Warehouse.countDocuments({ vendor: vendorId });
    const suffix = String(count + 1).padStart(4, "0");
    return `#WRH${suffix}`;
};

const resolveWarehouseTenant = async (payload: Partial<IWarehouse>, tenant?: ITenantScope) => {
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
            "Company/Vendor context is required to create a warehouse."
        );
    }

    return { vendorId, branchId };
};

const createWarehouse = async (payload: Partial<IWarehouse>, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveWarehouseTenant(payload, tenant);
    const trimmedName = payload.name?.trim() || "";
    const email = payload.email?.trim().toLowerCase() || undefined;
    const phone = payload.phone?.trim() || undefined;

    const duplicate = await Warehouse.findOne({
        vendor: vendorId,
        ...(branchId ? { branch: branchId } : { branch: { $exists: false } }),
        name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
        isDeleted: { $ne: true },
    });

    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            "A warehouse with this name already exists for this company/branch."
        );
    }

    const warehouseCode = await generateWarehouseCode(vendorId);
    const contactUserId = toObjectId(payload.contactUser as string | Types.ObjectId | undefined);

    const created = await Warehouse.create({
        ...payload,
        warehouseCode,
        name: trimmedName,
        contactPerson: payload.contactPerson?.trim(),
        ...(contactUserId ? { contactUser: contactUserId } : { contactUser: undefined }),
        email,
        phone,
        capacity: Number(payload.capacity) || 0,
        used: Number(payload.used) || 0,
        vendor: vendorId,
        ...(branchId ? { branch: branchId } : {}),
    });

    return Warehouse.findById(created._id)
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("contactUser", "name email phone");
};

const getAllWarehouses = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const baseFilter: Record<string, any> = {
        isDeleted: { $ne: true },
        ...tenantFilter,
    };

    const { startDate, endDate, ...restQuery } = query;
    if (startDate || endDate) {
        const createdAtFilter: Record<string, Date> = {};
        if (startDate) {
            const parsedStart = new Date(startDate);
            if (!Number.isNaN(parsedStart.getTime())) {
                createdAtFilter.$gte = parsedStart;
            }
        }
        if (endDate) {
            const parsedEnd = new Date(endDate);
            if (!Number.isNaN(parsedEnd.getTime())) {
                parsedEnd.setHours(23, 59, 59, 999);
                createdAtFilter.$lte = parsedEnd;
            }
        }
        if (Object.keys(createdAtFilter).length > 0) {
            baseFilter.createdAt = createdAtFilter;
        }
    }

    const cleanQuery = { ...restQuery };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Warehouse.find(baseFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("contactUser", "name email phone"),
        cleanQuery
    );

    const warehousesQuery = queryBuilder
        .search(warehouseSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        warehousesQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const getSingleWarehouse = async (id: string, tenant?: ITenantScope) => {
    const warehouse = await Warehouse.findOne({ _id: id, isDeleted: { $ne: true } })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("contactUser", "name email phone");

    assertDocumentTenantAccess(warehouse, tenant, "Warehouse");
    return warehouse;
};

const updateWarehouse = async (
    id: string,
    payload: Partial<IWarehouse>,
    tenant?: ITenantScope
) => {
    const existing = await Warehouse.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Warehouse");
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Warehouse not found.");
    }

    if (payload.name?.trim()) {
        const duplicate = await Warehouse.findOne({
            _id: { $ne: id },
            vendor: existing.vendor,
            ...(existing.branch ? { branch: existing.branch } : { branch: { $exists: false } }),
            name: { $regex: new RegExp(`^${escapeRegex(payload.name.trim())}$`, "i") },
            isDeleted: { $ne: true },
        });
        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another warehouse with this name already exists for this company/branch."
            );
        }
    }

    const email = payload.email !== undefined ? payload.email.trim().toLowerCase() || undefined : undefined;
    const phone = payload.phone !== undefined ? payload.phone.trim() || undefined : undefined;

    const updateDoc: Record<string, any> = {
        ...payload,
        ...(payload.name ? { name: payload.name.trim() } : {}),
        ...(payload.contactPerson ? { contactPerson: payload.contactPerson.trim() } : {}),
        ...(payload.email !== undefined ? { email } : {}),
        ...(payload.phone !== undefined ? { phone } : {}),
        ...(payload.capacity !== undefined ? { capacity: Number(payload.capacity) || 0 } : {}),
        ...(payload.used !== undefined ? { used: Number(payload.used) || 0 } : {}),
    };

    if ("contactUser" in payload) {
        const contactUserId = toObjectId(payload.contactUser as string | Types.ObjectId | undefined);
        if (contactUserId) {
            updateDoc.contactUser = contactUserId;
        } else {
            delete updateDoc.contactUser;
            updateDoc.$unset = { contactUser: 1 };
        }
    }

    const updated = await Warehouse.findByIdAndUpdate(id, updateDoc, {
        new: true,
        runValidators: true,
    })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("contactUser", "name email phone");

    return updated;
};

const deleteWarehouse = async (id: string, tenant?: ITenantScope) => {
    const existing = await Warehouse.findOne({ _id: id, isDeleted: { $ne: true } });
    assertDocumentTenantAccess(existing, tenant, "Warehouse");
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Warehouse not found.");
    }

    await Warehouse.findByIdAndUpdate(id, {
        isDeleted: true,
        status: "Inactive",
    });

    return null;
};

export const WarehouseService = {
    createWarehouse,
    getAllWarehouses,
    getSingleWarehouse,
    updateWarehouse,
    deleteWarehouse,
};
