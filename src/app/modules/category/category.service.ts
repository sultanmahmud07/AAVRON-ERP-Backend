/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import { deleteImageFromCLoudinary } from "../../config/cloudinary.config";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    assertDocumentTenantAccess,
    buildTenantMongoFilter,
    isPlatformAdminRole,
    isTenantManagerRole,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { categorySearchableFields } from "./category.constant";
import { ICategory } from "./category.interface";
import { Category } from "./category.model";

const resolveCategoryTenant = async (payload: Partial<ICategory>, tenant?: ITenantScope) => {
    let vendorId = isPlatformAdminRole(tenant?.role)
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
            "Company/Vendor context is required to manage categories."
        );
    }

    return { vendorId, branchId };
};

const createCategory = async (payload: ICategory, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveCategoryTenant(payload, tenant);

    const dupFilter: Record<string, any> = {
        $or: [{ slug: payload.slug }, { name: payload.name }],
    };
    if (vendorId) dupFilter.vendor = vendorId;
    else dupFilter.vendor = { $exists: false };

    if (branchId) dupFilter.branch = branchId;
    else dupFilter.branch = { $exists: false };

    const existingCategory = await Category.findOne(dupFilter);
    if (existingCategory) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "A category with this name or slug already exists in this branch/company."
        );
    }

    const category = await Category.create({
        ...payload,
        ...(vendorId ? { vendor: vendorId } : {}),
        ...(branchId ? { branch: branchId } : {}),
    });
    return category;
};

const getAllCategory = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        Category.find(tenantFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode"),
        cleanQuery
    );

    const categoriesData = queryBuilder
        .search(categorySearchableFields)
        .filter()
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        categoriesData.build(),
        queryBuilder.getMeta()
    ]);

    return {
        data,
        meta
    };
};

const getSingleCategory = async (slugOrId: string, tenant?: ITenantScope) => {
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(slugOrId);
    const tenantFilter = buildTenantMongoFilter(tenant, {
        allowUnassignedBranchForVendor: true,
    });
    const category = isObjectId
        ? await Category.findOne({ ...tenantFilter, $or: [{ _id: slugOrId }, { slug: slugOrId }] })
        : await Category.findOne({ ...tenantFilter, slug: slugOrId });

    if (!category) {
        throw new AppError(httpStatus.NOT_FOUND, "Category not found");
    }

    assertDocumentTenantAccess(category, tenant, "Category");

    return {
        data: category,
    };
};

const updateCategory = async (id: string, payload: Partial<ICategory>, tenant?: ITenantScope) => {
    const existingCategory = await Category.findById(id);
    if (!existingCategory) {
        throw new AppError(httpStatus.NOT_FOUND, "Category not found.");
    }

    assertDocumentTenantAccess(existingCategory, tenant, "Category");

    const effectiveVendor = existingCategory.vendor || toObjectId(payload.vendor) || tenant?.vendorId;
    const effectiveBranch =
        toObjectId(payload.branch) || existingCategory.branch || tenant?.branchId;

    if (payload.name || payload.slug) {
        const duplicateCategory = await Category.findOne({
            _id: { $ne: id },
            ...(effectiveVendor ? { vendor: effectiveVendor } : { vendor: { $exists: false } }),
            ...(effectiveBranch ? { branch: effectiveBranch } : { branch: { $exists: false } }),
            $or: [
                ...(payload.name ? [{ name: payload.name }] : []),
                ...(payload.slug ? [{ slug: payload.slug }] : []),
            ]
        });

        if (duplicateCategory) {
            throw new AppError(httpStatus.BAD_REQUEST, "A category with this name or slug already exists.");
        }
    }

    const updatedCategory = await Category.findByIdAndUpdate(id, payload, {
        new: true,
        runValidators: true
    });

    const oldImage = existingCategory.image || existingCategory.thumbnail;
    const newImage = payload.image || payload.thumbnail;
    if (newImage && oldImage && oldImage !== newImage) {
        await deleteImageFromCLoudinary(oldImage);
    }

    return updatedCategory;
};

const deleteCategory = async (id: string, tenant?: ITenantScope) => {
    const existingCategory = await Category.findById(id);
    if (!existingCategory) {
        throw new AppError(httpStatus.NOT_FOUND, "Category not found.");
    }

    assertDocumentTenantAccess(existingCategory, tenant, "Category");

    const imageToDelete = existingCategory.image || existingCategory.thumbnail;
    if (imageToDelete) {
        await deleteImageFromCLoudinary(imageToDelete);
    }

    await Category.findByIdAndDelete(id);
    return null;
};

export const CategoryService = {
    createCategory,
    getAllCategory,
    getSingleCategory,
    updateCategory,
    deleteCategory,
};
