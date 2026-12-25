/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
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
import { Product } from "../product/product.model";
import { Subcategory } from "../subcategory/subcategory.model";
import { categorySearchableFields } from "./category.constant";
import { ICategory } from "./category.interface";
import { Category } from "./category.model";

const slugify = (value: string) =>
    value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

const resolveCategoryTenant = async (payload: Partial<ICategory>, tenant?: ITenantScope) => {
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
            "Company/Vendor context is required to manage categories."
        );
    }

    return { vendorId, branchId };
};

const createCategory = async (payload: ICategory, tenant?: ITenantScope) => {
    const { vendorId, branchId } = await resolveCategoryTenant(payload, tenant);
    const name = payload.name.trim();
    const slug = payload.slug ? slugify(payload.slug) : slugify(name);

    const dupFilter: Record<string, any> = {
        $or: [{ slug }, { name }],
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
        name,
        slug,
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

    const [rawData, meta] = await Promise.all([
        categoriesData.build(),
        queryBuilder.getMeta()
    ]);

    const categoryIds = rawData.map((c: any) => c._id);
    const categorySlugs = rawData
        .map((c: any) => String(c.slug || "").toLowerCase())
        .filter(Boolean);

    const [subCounts, productCounts] = await Promise.all([
        categoryIds.length
            ? Subcategory.aggregate([
                  { $match: { category: { $in: categoryIds } } },
                  { $group: { _id: "$category", count: { $sum: 1 } } },
              ])
            : Promise.resolve([]),
        categorySlugs.length
            ? Product.aggregate([
                  {
                      $match: {
                          ...tenantFilter,
                          status: "Active",
                          categorySlug: { $in: categorySlugs },
                      },
                  },
                  { $group: { _id: { $toLower: "$categorySlug" }, count: { $sum: 1 } } },
              ])
            : Promise.resolve([]),
    ]);

    const subCountMap = new Map<string, number>();
    subCounts.forEach((entry: any) => {
        subCountMap.set(String(entry._id), entry.count);
    });

    const prodCountMap = new Map<string, number>();
    productCounts.forEach((entry: any) => {
        prodCountMap.set(String(entry._id || "").toLowerCase(), entry.count);
    });

    const data = rawData.map((cat: any) => {
        const obj = typeof cat.toObject === "function" ? cat.toObject() : cat;
        const slugKey = String(obj.slug || "").toLowerCase();
        const liveProductCount = prodCountMap.get(slugKey) || 0;
        return {
            ...obj,
            itemCount: liveProductCount > 0 ? liveProductCount : obj.itemCount || 0,
            subcategoriesCount: subCountMap.get(String(cat._id)) || 0,
        };
    });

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

    const childSubcategories = await Subcategory.find({ category: existingCategory._id });
    for (const sub of childSubcategories) {
        if (sub.image) {
            await deleteImageFromCLoudinary(sub.image).catch(() => null);
        }
    }
    await Subcategory.deleteMany({ category: existingCategory._id });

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
