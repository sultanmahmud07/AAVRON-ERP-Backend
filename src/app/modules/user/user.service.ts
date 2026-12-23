import bcryptjs from "bcryptjs";
import httpStatus from "http-status-codes";
import { buildTenantMongoFilter, isPlatformAdminRole, ITenantScope } from "../../utils/tenantScope";
import { JwtPayload } from "jsonwebtoken";
import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { QueryBuilder } from "../../utils/QueryBuilder";
import { userSearchableFields } from "./user.constant";
import { IAuthProvider, IUser, Role } from "./user.interface";
import { User } from "./user.model";

const createUser = async (payload: Partial<IUser>) => {
    const { email, password, ...rest } = payload;

    const isUserExist = await User.findOne({ email })

    if (isUserExist) {
        throw new AppError(httpStatus.BAD_REQUEST, "User Already Exist")
    }

    const hashedPassword = await bcryptjs.hash(password as string, Number(envVars.BCRYPT_SALT_ROUND))

    const authProvider: IAuthProvider = { provider: "credentials", providerId: email as string }


    const user = await User.create({
        email,
        password: hashedPassword,
        auths: [authProvider],
        ...rest
    })

    return user

}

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

    if (decodedToken.role === Role.ADMIN && ifUserExist.role === Role.SUPER_ADMIN) {
        throw new AppError(401, "You are not authorized")
    }

    if (decodedToken.role === Role.VENDOR || decodedToken.role === Role.BRANCH_MANAGER) {
        const callerVendor = decodedToken.vendor ? String(decodedToken.vendor) : null;
        const targetVendor = ifUserExist.vendor ? String(ifUserExist.vendor) : null;
        if (userId !== decodedToken.userId && (!callerVendor || callerVendor !== targetVendor)) {
            throw new AppError(httpStatus.FORBIDDEN, "You can only manage users within your company/vendor");
        }
        if (payload.role && (payload.role === Role.ADMIN || payload.role === Role.SUPER_ADMIN)) {
            throw new AppError(httpStatus.FORBIDDEN, "You cannot assign platform admin roles");
        }
        if (payload.vendor && callerVendor && String(payload.vendor) !== callerVendor) {
            throw new AppError(httpStatus.FORBIDDEN, "You cannot reassign user to another vendor");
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

    return newUpdatedUser
}


const getAllUsers = async (query: Record<string, string>, tenant?: ITenantScope) => {
    const baseFilter: Record<string, unknown> = {};
    if (tenant && !isPlatformAdminRole(tenant.role)) {
        Object.assign(baseFilter, buildTenantMongoFilter(tenant));
    } else if (tenant?.vendorId || tenant?.branchId) {
        Object.assign(baseFilter, buildTenantMongoFilter(tenant));
    }

    const cleanQuery = { ...query };
    delete cleanQuery.vendor;
    delete cleanQuery.vendorId;
    delete cleanQuery.branch;
    delete cleanQuery.branchId;

    const queryBuilder = new QueryBuilder(
        User.find(baseFilter)
            .populate("vendor", "name slug shortName")
            .populate("branch", "branchName branchCode"),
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
        .populate("branch", "branchName branchCode");
    return {
        data: user
    }
};
const getMe = async (userId: string) => {
    const user = await User.findById(userId)
        .select("-password")
        .populate("vendor", "name slug shortName businessType status")
        .populate("branch", "branchName branchCode status")
        .populate("branches", "branchName branchCode status");
    return {
        data: user
    }
};

export const UserServices = {
    createUser,
    getAllUsers,
    getSingleUser,
    updateUser,
    getMe
}