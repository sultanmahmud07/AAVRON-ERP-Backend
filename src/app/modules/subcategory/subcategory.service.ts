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
import { Category } from "../category/category.model";
import { subcategorySearchableFields } from "./subcategory.constant";
import { ISubcategory } from "./subcategory.interface";
import { Subcategory } from "./subcategory.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const createSubcategory = async (payload: ISubcategory, tenant?: ITenantScope) => {
    const parentCategory = await Category.findById(payload.category);
    if (!parentCategory) {
        throw new AppError(httpStatus.NOT_FOUND, "Parent category not found.");
    }

    assertDocumentTenantAccess(parentCategory, tenant, "Category");

    const vendorId =
        parentCategory.vendor ||
        (tenant?.isPlatformAdmin
            ? toObjectId(payload.vendor) || tenant?.vendorId
            : tenant?.vendorId);
    const branchId = parentCategory.branch || tenant?.branchId || toObjectId(payload.branch);

    if (isTenantManagerRole(tenant?.role) && !vendorId && parentCategory.vendor) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Company/Vendor context is required to manage subcategories."
        );
    }

    const name = payload.name.trim();
    const slug = payload.slug ? slugify(payload.slug) : slugify(name);

    const dupFilter: Record<string, any> = {
        category: parentCategory._id,
        $or: [{ slug }, { name }],
    };
    if (vendorId) dupFilter.vendor = vendorId;
    else dupFilter.vendor = { $exists: false };

    if (branchId) dupFilter.branch = branchId;
    else dupFilter.branch = { $exists: false };

    const duplicate = await Subcategory.findOne(dupFilter);
    if (duplicate) {
        throw new AppError(
            httpStatus.CONFLICT,
            "A subcategory with this name or slug already exists under the selected category."
        );
    }

    const created = await Subcategory.create({
        ...payload,
        name,
        slug,
        category: parentCategory._id,
        ...(vendorId ? { vendor: vendorId } : {}),
        ...(branchId ? { branch: branchId } : {}),
    });

    return Subcategory.findById(created._id)
        .populate("category", "name slug image status")
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");
};

const getAllSubcategories = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Subcategory.find(tenantFilter)
            .populate("category", "name slug image status")
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode"),
        cleanQuery
    );

    const subcategoriesData = queryBuilder
        .search(subcategorySearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        subcategoriesData.build(),
        queryBuilder.getMeta(),
    ]);

    return { data, meta };
};

const getSingleSubcategory = async (slugOrId: string, tenant?: ITenantScope) => {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const subcategory = isObjectId
        ? await Subcategory.findOne({
              ...tenantFilter,
              $or: [{ _id: slugOrId }, { slug: slugOrId }],
          }).populate("category", "name slug image status")
        : await Subcategory.findOne({ ...tenantFilter, slug: slugOrId }).populate(
              "category",
              "name slug image status"
          );

    if (!subcategory) {
        throw new AppError(httpStatus.NOT_FOUND, "Subcategory not found.");
    }

    assertDocumentTenantAccess(subcategory, tenant, "Subcategory");
    return subcategory;
};

const updateSubcategory = async (
    id: string,
    payload: Partial<ISubcategory>,
    tenant?: ITenantScope
) => {
    const existing = await Subcategory.findById(id);
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Subcategory not found.");
    }

    assertDocumentTenantAccess(existing, tenant, "Subcategory");

    const targetCategoryId = payload.category || existing.category;
    if (payload.category && String(payload.category) !== String(existing.category)) {
        const nextParent = await Category.findById(payload.category);
        if (!nextParent) {
            throw new AppError(httpStatus.NOT_FOUND, "Target parent category not found.");
        }
        assertDocumentTenantAccess(nextParent, tenant, "Category");
    }

    if (payload.name || payload.slug || payload.category) {
        const nextName = payload.name ? payload.name.trim() : existing.name;
        const nextSlug = payload.slug
            ? slugify(payload.slug)
            : payload.name
                ? slugify(nextName)
                : existing.slug;

        const duplicate = await Subcategory.findOne({
            _id: { $ne: id },
            category: targetCategoryId,
            ...(existing.vendor ? { vendor: existing.vendor } : { vendor: { $exists: false } }),
            ...(existing.branch ? { branch: existing.branch } : { branch: { $exists: false } }),
            $or: [{ name: nextName }, { slug: nextSlug }],
        });

        if (duplicate) {
            throw new AppError(
                httpStatus.CONFLICT,
                "Another subcategory with this name or slug already exists under the selected category."
            );
        }

        payload.name = nextName;
        payload.slug = nextSlug;
    }

    const updated = await Subcategory.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true,
    })
        .populate("category", "name slug image status")
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode");

    if (payload.image && existing.image && existing.image !== payload.image) {
        await deleteImageFromCLoudinary(existing.image);
    }

    return updated;
};

const deleteSubcategory = async (id: string, tenant?: ITenantScope) => {
    const existing = await Subcategory.findById(id);
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "Subcategory not found.");
    }

    assertDocumentTenantAccess(existing, tenant, "Subcategory");

    if (existing.image) {
        await deleteImageFromCLoudinary(existing.image);
    }

    await Subcategory.findByIdAndDelete(id);
    return null;
};

export const SubcategoryService = {
    createSubcategory,
    getAllSubcategories,
    getSingleSubcategory,
    updateSubcategory,
    deleteSubcategory,
};
