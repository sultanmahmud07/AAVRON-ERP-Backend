/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { deleteImageFromCLoudinary } from "../../config/cloudinary.config";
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
import { Product } from "../product/product.model";
import { brandSearchableFields } from "./brand.constant";
import { IBrand } from "./brand.interface";
import { Brand } from "./brand.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const resolveBrandTenant = async (payload: Partial<IBrand>, tenant?: ITenantScope) => {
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
            "Company/Vendor context is required to manage brands."
        );
    }

    return { vendorId, branchId };
};

const createBrand = async (payload: IBrand, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveBrandTenant(payload, tenant);
    const name = payload.name.trim();
    const slug = payload.slug ? slugify(payload.slug) : slugify(name);

    const dupFilter: Record<string, any> = {
        isDeleted: { $ne: true },
        $or: [{ slug }, { name }],
    };
    if (vendorId) dupFilter.vendor = vendorId;
    else dupFilter.vendor = { $exists: false };

    if (branchId) dupFilter.branch = branchId;
    else dupFilter.branch = { $exists: false };

    const duplicate = await Brand.findOne(dupFilter);
    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            "A brand with this name or slug already exists in this branch/company."
        );
    }

    const created = await Brand.create({
        ...payload,
        name,
        slug,
        ...(vendorId ? { vendor: vendorId } : {}),
        ...(branchId ? { branch: branchId } : {}),
    });

    return Brand.findById(created._id)
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");
};

const getAllBrands = async (query: Record<string, string>, tenant?: ITenantScope) => {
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
        Brand.find(baseFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode"),
        cleanQuery
    );

    const brandsQuery = queryBuilder
        .search(brandSearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [rawData, meta] = await Promise.all([
        brandsQuery.build(),
        queryBuilder.getMeta(),
    ]);

    const brandIds = rawData.map((b: any) => b._id);
    const productCounts = brandIds.length
        ? await Product.aggregate([
              { $match: { brand: { $in: brandIds } } },
              { $group: { _id: "$brand", count: { $sum: 1 } } },
          ])
        : [];
    const countMap = new Map<string, number>();
    productCounts.forEach((p: any) => countMap.set(String(p._id), p.count));

    const data = rawData.map((b: any) => ({
        ...(typeof b.toObject === "function" ? b.toObject() : b),
        productCount: countMap.get(String(b._id)) || 0,
    }));

    return { data, meta };
};

const getSingleBrand = async (slugOrId: string, tenant?: ITenantScope) => {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const brand = isObjectId
        ? await Brand.findOne({
              isDeleted: { $ne: true },
              ...tenantFilter,
              $or: [{ _id: slugOrId }, { slug: slugOrId }],
          })
        : await Brand.findOne({ isDeleted: { $ne: true }, ...tenantFilter, slug: slugOrId });

    assertDocumentTenantAccess(brand, tenant, "Brand");
    return brand;
};

const updateBrand = async (
    id: string,
    payload: Partial<IBrand>,
    tenant?: ITenantScope
) => {
    const existing = await Brand.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Brand not found.");
    }

    assertDocumentTenantAccess(existing, tenant, "Brand");

    const effectiveVendor = existing.vendor || toObjectId(payload.vendor) || tenant?.vendorId;
    const effectiveBranch =
        toObjectId(payload.branch) || existing.branch || tenant?.branchId;

    if (payload.name || payload.slug) {
        const nextName = payload.name ? payload.name.trim() : existing.name;
        const nextSlug = payload.slug ? slugify(payload.slug) : slugify(nextName);

        const duplicate = await Brand.findOne({
            _id: { $ne: id },
            isDeleted: { $ne: true },
            ...(effectiveVendor ? { vendor: effectiveVendor } : { vendor: { $exists: false } }),
            ...(effectiveBranch ? { branch: effectiveBranch } : { branch: { $exists: false } }),
            $or: [{ name: nextName }, { slug: nextSlug }],
        });

        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another brand with this name or slug already exists."
            );
        }

        payload.name = nextName;
        payload.slug = nextSlug;
    }

    const updated = await Brand.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true,
    })
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");

    if (payload.logo && existing.logo && payload.logo !== existing.logo) {
        await deleteImageFromCLoudinary(existing.logo);
    }

    return updated;
};

const deleteBrand = async (id: string, tenant?: ITenantScope) => {
    const existing = await Brand.findOne({ _id: id, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Brand not found.");
    }

    assertDocumentTenantAccess(existing, tenant, "Brand");

    if (existing.logo) {
        await deleteImageFromCLoudinary(existing.logo);
    }

    await Brand.findByIdAndDelete(id);
    return null;
};

export const BrandService = {
    createBrand,
    getAllBrands,
    getSingleBrand,
    updateBrand,
    deleteBrand,
};
