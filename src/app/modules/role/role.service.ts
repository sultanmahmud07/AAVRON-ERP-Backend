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
import {
    buildPermissionMatrix,
    DEFAULT_VENDOR_ROLE_TEMPLATES,
    roleSearchableFields,
} from "./role.constant";
import { IVendorRole } from "./role.interface";
import { VendorRole } from "./role.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const ensureDefaultRolesForVendor = async (vendorId?: Types.ObjectId) => {
    const filter: Record<string, any> = { isDeleted: { $ne: true } };
    if (vendorId) filter.vendor = vendorId;
    else filter.vendor = { $exists: false };

    const count = await VendorRole.countDocuments(filter);
    if (count > 0) return;

    const docs = DEFAULT_VENDOR_ROLE_TEMPLATES.map((tpl) => ({
        name: tpl.name,
        slug: tpl.slug,
        baseRole: tpl.baseRole,
        ...(vendorId ? { vendor: vendorId } : {}),
        description: tpl.description,
        status: tpl.status,
        isSystem: tpl.isSystem,
        permissions: tpl.permissions,
    }));

    try {
        await VendorRole.insertMany(docs, { ordered: false });
    } catch {
        // Ignore duplicate key races on concurrent first load
    }
};

const createRole = async (payload: Partial<IVendorRole>, tenant?: ITenantScope) => {
    const vendorId = isPlatformAdminRole(tenant?.role, tenant?.vendorId)
        ? toObjectId(payload.vendor) || tenant?.vendorId
        : tenant?.vendorId;

    if (!isPlatformAdminRole(tenant?.role, tenant?.vendorId) && !vendorId) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "Company/Vendor context is required to create a role."
        );
    }

    const name = (payload.name || "").trim();
    const slug = payload.slug ? slugify(payload.slug) : slugify(name);

    const dupFilter: Record<string, any> = {
        isDeleted: { $ne: true },
        $or: [{ name }, { slug }],
    };
    if (vendorId) dupFilter.vendor = vendorId;
    else dupFilter.vendor = { $exists: false };

    const duplicate = await VendorRole.findOne(dupFilter);
    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            "A role with this name already exists for this company."
        );
    }

    const baseRole = payload.baseRole || Role.STAFF;
    if (baseRole === Role.SUPER_ADMIN) {
        throw new AppError(httpStatus.FORBIDDEN, "Cannot create a Super Admin custom role.");
    }

    const defaultAll =
        baseRole === Role.ADMIN
            ? { view: true, create: true, edit: true, delete: true, export: true }
            : { view: true, create: false, edit: false, delete: false, export: false };

    const permissions = payload.permissions
        ? buildPermissionMatrix(payload.permissions)
        : buildPermissionMatrix({}, defaultAll);

    const roleDoc = await VendorRole.create({
        name,
        slug,
        baseRole,
        ...(vendorId ? { vendor: vendorId } : {}),
        description: payload.description?.trim(),
        status: payload.status || "Active",
        isSystem: false,
        permissions,
        createdBy: toObjectId(tenant?.userId),
    });

    return roleDoc;
};

const getAllRoles = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const targetVendorId = tenant?.vendorId;
    await ensureDefaultRolesForVendor(targetVendorId);

    const baseFilter: Record<string, any> = { isDeleted: { $ne: true } };
    if (targetVendorId) {
        baseFilter.vendor = targetVendorId;
    } else if (!isPlatformAdminRole(tenant?.role, tenant?.vendorId)) {
        baseFilter.vendor = { $exists: false };
    } else if (query.scope === "global") {
        baseFilter.vendor = { $exists: false };
    }

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;
    delete cleanQuery.scope;

    const queryBuilder = new QueryBuilder(
        VendorRole.find(baseFilter).populate("vendor", "name slug shortName"),
        cleanQuery
    );

    const rolesQuery = queryBuilder
        .search(roleSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([rolesQuery.build(), queryBuilder.getMeta()]);
    return { data, meta };
};

const getSingleRole = async (id: string, tenant?: ITenantScope) => {
    const roleDoc = await VendorRole.findOne({ _id: id, isDeleted: { $ne: true } }).populate(
        "vendor",
        "name slug shortName"
    );

    assertDocumentTenantAccess(roleDoc, tenant, "Role");
    return roleDoc;
};

const updateRole = async (
    id: string,
    payload: Partial<IVendorRole>,
    tenant?: ITenantScope
) => {
    const existing = await VendorRole.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Role not found.");
    }

    if (!isPlatformAdminRole(tenant?.role, tenant?.vendorId)) {
        assertDocumentTenantAccess(existing, tenant, "Role");
    }

    if (payload.name || payload.slug) {
        const nextName = payload.name ? payload.name.trim() : existing.name;
        const nextSlug = payload.slug ? slugify(payload.slug) : slugify(nextName);

        const dupFilter: Record<string, any> = {
            _id: { $ne: id },
            isDeleted: { $ne: true },
            $or: [{ name: nextName }, { slug: nextSlug }],
        };
        if (existing.vendor) dupFilter.vendor = existing.vendor;
        else dupFilter.vendor = { $exists: false };

        const duplicate = await VendorRole.findOne(dupFilter);
        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another role with this name already exists for this company."
            );
        }

        payload.name = nextName;
        payload.slug = nextSlug;
    }

    if (payload.permissions) {
        payload.permissions = buildPermissionMatrix(payload.permissions);
    }

    const updated = await VendorRole.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true,
    }).populate("vendor", "name slug shortName");

    return updated;
};

const deleteRole = async (id: string, tenant?: ITenantScope) => {
    const existing = await VendorRole.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Role not found.");
    }

    if (!isPlatformAdminRole(tenant?.role, tenant?.vendorId)) {
        assertDocumentTenantAccess(existing, tenant, "Role");
    }

    if (existing.isSystem) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            `System role "${existing.name}" cannot be deleted. You can edit its permissions instead.`
        );
    }

    await VendorRole.findByIdAndUpdate(id, { isDeleted: true, status: "Inactive" });
    return null;
};

export const RoleService = {
    ensureDefaultRolesForVendor,
    createRole,
    getAllRoles,
    getSingleRole,
    updateRole,
    deleteRole,
};
