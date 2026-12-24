import bcryptjs from "bcryptjs";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import {
    buildTenantMongoFilter,
    ITenantScope,
    toObjectId,
} from "../../utils/tenantScope";
import { Branch } from "../branch/branch.model";
import { CUSTOMER_SOURCE } from "../customer/customer.interface";
import { CustomerService } from "../customer/customer.service";
import { VendorRole } from "../role/role.model";
import { userSearchableFields } from "./user.constant";
import { IAuthProvider, IsActive, IUser, Role } from "./user.interface";
import { User } from "./user.model";

const createUser = async (payload: Partial<IUser>, tenant?: ITenantScope) => {
    const { email, password, ...rest } = payload;

    const isUserExist = await User.findOne({ email })

    if (isUserExist) {
        throw new AppError(httpStatus.BAD_REQUEST, "User Already Exist")
    }

    const hashedPassword = await bcryptjs.hash(password as string, Number(envVars.BCRYPT_SALT_ROUND))

    const authProvider: IAuthProvider = { provider: "credentials", providerId: email as string }
    const vendorId = toObjectId(payload.vendor) || tenant?.vendorId;
    const branchId = toObjectId(payload.branch) || tenant?.branchId;

    const user = await User.create({
        email,
        password: hashedPassword,
        auths: [authProvider],
        ...rest,
        ...(vendorId ? { vendor: vendorId } : {}),
        ...(branchId ? { branch: branchId } : {}),
    })

    if (vendorId && (!user.role || user.role === Role.USER)) {
        try {
            await CustomerService.syncVendorCustomer({
                vendorId,
                branchId,
                userId: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                address: user.address,
                source: CUSTOMER_SOURCE.WEBSITE_SIGNUP,
            });
        } catch {
            // Non-blocking customer CRM sync on user signup
        }
    }

    return user

}

const createTeamMember = async (
    payload: Partial<IUser> & { password: string },
    decodedToken: JwtPayload,
    tenant?: ITenantScope
) => {
    const email = (payload.email || "").toLowerCase().trim();
    const isUserExist = await User.findOne({ email, isDeleted: { $ne: true } });
    if (isUserExist) {
        throw new AppError(httpStatus.CONFLICT, "A user with this email already exists.");
    }

    const isSuper = decodedToken.role === Role.SUPER_ADMIN;
    const isPlatformAdmin = Boolean(tenant?.isPlatformAdmin);

    const targetVendorId = isPlatformAdmin
        ? toObjectId(payload.vendor) || tenant?.vendorId
        : tenant?.vendorId || toObjectId(decodedToken.vendor);

    if (!isPlatformAdmin && !targetVendorId) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "Company/Vendor context is required to add team members."
        );
    }

    if (payload.role === Role.SUPER_ADMIN) {
        throw new AppError(httpStatus.FORBIDDEN, "Cannot create a Super Admin user here.");
    }

    let resolvedRole: Role = payload.role || Role.STAFF;
    const resolvedCustomRoleId = toObjectId(payload.customRole);

    if (resolvedCustomRoleId) {
        const roleDoc = await VendorRole.findOne({
            _id: resolvedCustomRoleId,
            isDeleted: { $ne: true },
        });
        if (!roleDoc) {
            throw new AppError(httpStatus.NOT_FOUND, "Selected custom role not found.");
        }
        if (roleDoc.vendor && targetVendorId && !roleDoc.vendor.equals(targetVendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Selected role belongs to another company/vendor."
            );
        }
        if (!payload.role && roleDoc.baseRole) {
            resolvedRole = roleDoc.baseRole;
        }
    }

    if (decodedToken.role === Role.BRANCH_MANAGER) {
        if (resolvedRole !== Role.STAFF && resolvedRole !== Role.USER) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "Branch Managers can only create Staff accounts for their branch."
            );
        }
    }

    if (!isSuper && resolvedRole === Role.ADMIN && !targetVendorId) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "Only Super Admin can create platform-level Admins without a vendor."
        );
    }

    // Validate assigned branch & branches belong to targetVendorId
    const primaryBranchId =
        decodedToken.role === Role.BRANCH_MANAGER
            ? tenant?.branchId
            : toObjectId(payload.branch);

    const branchIdList = Array.isArray(payload.branches)
        ? payload.branches
              .map((b) => toObjectId(b))
              .filter((b): b is NonNullable<typeof b> => Boolean(b))
        : [];

    if (primaryBranchId && !branchIdList.some((b) => b.equals(primaryBranchId))) {
        branchIdList.unshift(primaryBranchId);
    }

    if (branchIdList.length > 0 && targetVendorId) {
        const validCount = await Branch.countDocuments({
            _id: { $in: branchIdList },
            vendor: targetVendorId,
            isDeleted: { $ne: true },
        });
        if (validCount !== branchIdList.length) {
            throw new AppError(
                httpStatus.BAD_REQUEST,
                "One or more assigned branches do not belong to this vendor."
            );
        }
    }

    const hashedPassword = await bcryptjs.hash(
        payload.password,
        Number(envVars.BCRYPT_SALT_ROUND || 10)
    );

    const created = await User.create({
        name: payload.name,
        email,
        password: hashedPassword,
        phone: payload.phone,
        address: payload.address,
        department: payload.department,
        role: resolvedRole,
        ...(targetVendorId ? { vendor: targetVendorId } : {}),
        ...(primaryBranchId ? { branch: primaryBranchId } : {}),
        ...(branchIdList.length > 0 ? { branches: branchIdList } : {}),
        ...(resolvedCustomRoleId ? { customRole: resolvedCustomRoleId } : {}),
        ...(payload.permissions ? { permissions: payload.permissions } : {}),
        isVerified: true,
        isActive: payload.isActive || IsActive.ACTIVE,
        auths: [{ provider: "credentials", providerId: email }],
    });

    return User.findById(created._id)
        .select("-password")
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("branches", "branchName branchCode")
        .populate("customRole", "name slug baseRole permissions status");
};

const updateUser = async (userId: string, payload: Partial<IUser>, decodedToken: JwtPayload) => {

    if (decodedToken.role === Role.USER || decodedToken.role === Role.STAFF) {
        if (userId !== decodedToken.userId) {
            throw new AppError(401, "You are not authorized")
        }
    }

    const ifUserExist = await User.findById(userId);

    if (!ifUserExist) {
        throw new AppError(httpStatus.NOT_FOUND, "User Not Found")
    }

    if (decodedToken.role !== Role.SUPER_ADMIN && ifUserExist.role === Role.SUPER_ADMIN) {
        throw new AppError(403, "You are not authorized to modify a Super Admin")
    }

    if (
        decodedToken.role === Role.VENDOR ||
        decodedToken.role === Role.BRANCH_MANAGER ||
        (decodedToken.role === Role.ADMIN && decodedToken.vendor)
    ) {
        const callerVendor = decodedToken.vendor ? String(decodedToken.vendor) : null;
        const targetVendor = ifUserExist.vendor ? String(ifUserExist.vendor) : null;
        if (userId !== decodedToken.userId && (!callerVendor || callerVendor !== targetVendor)) {
            throw new AppError(httpStatus.FORBIDDEN, "You can only manage users within your company/vendor");
        }
        if (payload.role === Role.SUPER_ADMIN) {
            throw new AppError(httpStatus.FORBIDDEN, "You cannot assign Super Admin role");
        }
        if (payload.role === Role.ADMIN && !callerVendor) {
            throw new AppError(httpStatus.FORBIDDEN, "You cannot assign platform admin roles");
        }
        if (payload.vendor && callerVendor && String(payload.vendor) !== callerVendor) {
            throw new AppError(httpStatus.FORBIDDEN, "You cannot reassign user to another vendor");
        }
    }

    if (payload.customRole) {
        const roleDoc = await VendorRole.findById(payload.customRole);
        if (roleDoc && !payload.role && roleDoc.baseRole && roleDoc.baseRole !== Role.SUPER_ADMIN) {
            payload.role = roleDoc.baseRole;
        }
    }

    if (payload.role) {
        if (decodedToken.role === Role.USER || decodedToken.role === Role.STAFF) {
            throw new AppError(httpStatus.FORBIDDEN, "You are not authorized");
        }
    }

    if (payload.isActive || payload.isDeleted || payload.isVerified) {
        if (decodedToken.role === Role.USER || decodedToken.role === Role.STAFF) {
            throw new AppError(httpStatus.FORBIDDEN, "You are not authorized");
        }
    }

    const newUpdatedUser = await User.findByIdAndUpdate(userId, payload, { new: true, runValidators: true })
        .select("-password")
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("branches", "branchName branchCode")
        .populate("customRole", "name slug baseRole permissions status")

    return newUpdatedUser
}


const getAllUsers = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const baseFilter: Record<string, unknown> = { isDeleted: { $ne: true } };
    if (tenant && !tenant.isPlatformAdmin) {
        Object.assign(baseFilter, buildTenantMongoFilter(tenant, { allowUnassignedBranchForVendor: true }));
    } else if (tenant?.vendorId || tenant?.branchId) {
        Object.assign(baseFilter, buildTenantMongoFilter(tenant, { allowUnassignedBranchForVendor: true }));
    }

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        User.find(baseFilter)
            .select("-password")
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode")
            .populate("branches", "branchName branchCode")
            .populate("customRole", "name slug baseRole permissions status"),
        cleanQuery
    )
    const usersData = queryBuilder
        .filter()
        .search(userSearchableFields)
        .sort()
        .fields()
        .paginate();

    const [data, meta] = await Promise.all([
        usersData.build(),
        queryBuilder.getMeta()
    ])

    return {
        data,
        meta
    }
};
const getSingleUser = async (id: string) => {
    const user = await User.findById(id)
        .select("-password")
        .populate("vendor", "name slug shortName")
        .populate("branch", "branchName branchCode")
        .populate("branches", "branchName branchCode")
        .populate("customRole", "name slug baseRole permissions status");
    return {
        data: user
    }
};
const getMe = async (userId: string) => {
    const user = await User.findById(userId)
        .select("-password")
        .populate("vendor", "name slug shortName businessType status")
        .populate("branch", "branchName branchCode status")
        .populate("branches", "branchName branchCode status")
        .populate("customRole", "name slug baseRole permissions status");
    return {
        data: user
    }
};

const deleteUser = async (userId: string, decodedToken: JwtPayload, tenant?: ITenantScope) => {
    if (userId === decodedToken.userId) {
        throw new AppError(httpStatus.BAD_REQUEST, "You cannot delete your own account.");
    }

    const existing = await User.findOne({ _id: userId, isDeleted: { $ne: true } });
    if (!existing) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found.");
    }

    if (existing.role === Role.SUPER_ADMIN) {
        throw new AppError(httpStatus.FORBIDDEN, "Super Admin accounts cannot be deleted.");
    }

    if (!tenant?.isPlatformAdmin) {
        if (!tenant?.vendorId || !existing.vendor || !existing.vendor.equals(tenant.vendorId)) {
            throw new AppError(
                httpStatus.FORBIDDEN,
                "You can only delete users within your company/vendor."
            );
        }
    }

    await User.findByIdAndUpdate(userId, {
        isDeleted: true,
        isActive: IsActive.INACTIVE,
    });

    return null;
};

export const UserServices = {
    createUser,
    createTeamMember,
    getAllUsers,
    getSingleUser,
    updateUser,
    deleteUser,
    getMe
}