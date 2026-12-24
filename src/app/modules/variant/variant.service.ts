/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    isTenantManagerRole,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { variantSearchableFields } from "./variant.constant";
import { IVariant } from "./variant.interface";
import { Variant } from "./variant.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const resolveVariantTenant = async (payload: Partial<IVariant>, tenant?: ITenantScope) => {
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

    if (isTenantManagerRole(tenant?.role) && !vendorId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor context is required to manage variants and units."
        );
    }

    return { vendorId, branchId };
};

const createVariant = async (payload: Partial<IVariant>, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveVariantTenant(payload, tenant);
    const name = (payload.name || "").trim();
    const slug = payload.slug ? slugify(payload.slug) : slugify(name);
    const type = payload.type || "Attribute";

    const dupFilter: Record<string, any> = {
        isDeleted: { $ne: true },
        type,
        $or: [{ slug }, { name }],
    };
    if (vendorId) dupFilter.vendor = vendorId;
    else dupFilter.vendor = { $exists: false };

    if (branchId) dupFilter.branch = branchId;
    else dupFilter.branch = { $exists: false };

    const duplicate = await Variant.findOne(dupFilter);
    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            `A ${type.toLowerCase()} with this name already exists in this branch/company.`
        );
    }

    const cleanOptions = Array.isArray(payload.options)
        ? payload.options.map((o) => String(o).trim()).filter(Boolean)
        : [];

    const created = await Variant.create({
        ...payload,
        name,
        slug,
        type,
        options: cleanOptions,
        ...(vendorId ? { vendor: vendorId } : {}),
        ...(branchId ? { branch: branchId } : {}),
    });

    return Variant.findById(created._id)
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");
};

const getAllVariants = async (query: Record<string, string>, tenant?: ITenantScope) => {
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
        Variant.find(baseFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode"),
        cleanQuery
    );

    const variantsQuery = queryBuilder
        .search(variantSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        variantsQuery.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const getSingleVariant = async (id: string, tenant?: ITenantScope) => {
    const variant = await Variant.findOne({ _id: id, isDeleted: { $ne: true } })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");

    assertDocumentTenantAccess(variant, tenant, "Variant");
    return variant;
};

const updateVariant = async (
    id: string,
    payload: Partial<IVariant>,
    tenant?: ITenantScope
) => {
    const existing = await Variant.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Variant/Unit not found.");
    }

    assertDocumentTenantAccess(existing, tenant, "Variant");

    const effectiveVendor = existing.vendor || toObjectId(payload.vendor) || tenant?.vendorId;
    const effectiveBranch =
        toObjectId(payload.branch) || existing.branch || tenant?.branchId;
    const nextType = payload.type || existing.type;

    if (payload.name || payload.slug || payload.type) {
        const nextName = payload.name ? payload.name.trim() : existing.name;
        const nextSlug = payload.slug ? slugify(payload.slug) : slugify(nextName);

        const duplicate = await Variant.findOne({
            _id: { $ne: id },
            isDeleted: { $ne: true },
            type: nextType,
            ...(effectiveVendor ? { vendor: effectiveVendor } : { vendor: { $exists: false } }),
            ...(effectiveBranch ? { branch: effectiveBranch } : { branch: { $exists: false } }),
            $or: [{ name: nextName }, { slug: nextSlug }],
        });

        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                `Another ${nextType.toLowerCase()} with this name already exists.`
            );
        }

        payload.name = nextName;
        payload.slug = nextSlug;
    }

    if (Array.isArray(payload.options)) {
        payload.options = payload.options.map((o) => String(o).trim()).filter(Boolean);
    }

    return Variant.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true,
    })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");
};

const deleteVariant = async (id: string, tenant?: ITenantScope) => {
    const existing = await Variant.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Variant/Unit not found.");
    }

    assertDocumentTenantAccess(existing, tenant, "Variant");
    await Variant.findByIdAndDelete(id);
    return null;
};

export const VariantService = {
    createVariant,
    getAllVariants,
    getSingleVariant,
    updateVariant,
    deleteVariant,
};
