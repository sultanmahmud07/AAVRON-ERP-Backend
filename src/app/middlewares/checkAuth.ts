import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import { envVars } from "../config/env";
import AppError from "../errorHelpers/AppError";
import { IsActive } from "../modules/user/user.interface";
import { User } from "../modules/user/user.model";
import { verifyToken } from "../utils/jwt";
import { extractTenantInput, resolveTenantScope } from "../utils/tenantScope";

export const checkAuth = (...authRoles: string[]) => async (req: Request, res: Response, next: NextFunction) => {

    try {
        const rawToken = req.headers.authorization || req.cookies?.accessToken;
        const accessToken = rawToken?.startsWith("Bearer ") ? rawToken.split(" ")[1] : rawToken;

        if (!accessToken) {
            throw new AppError(httpStatus.UNAUTHORIZED, "No Token Recieved")
        }


        const verifiedToken = verifyToken(accessToken, envVars.JWT_ACCESS_SECRET) as JwtPayload

        const isUserExist = await User.findOne({ email: verifiedToken.email }).populate(
            "customRole",
            "name slug baseRole permissions status"
        )

        if (!isUserExist) {
            throw new AppError(httpStatus.UNAUTHORIZED, "User does not exist")
        }
        if (!isUserExist.isVerified) {
            throw new AppError(httpStatus.UNAUTHORIZED, "User is not verified")
        }
        if (isUserExist.isActive === IsActive.BLOCKED || isUserExist.isActive === IsActive.INACTIVE) {
            throw new AppError(httpStatus.UNAUTHORIZED, `User is ${isUserExist.isActive}`)
        }
        if (isUserExist.isDeleted) {
            throw new AppError(httpStatus.UNAUTHORIZED, "User is deleted")
        }

        if (!authRoles.includes(verifiedToken.role)) {
            throw new AppError(403, "You are not permitted to view this route!!!")
        }

        const customRoleObj = isUserExist.customRole as unknown as {
            _id?: unknown;
            name?: string;
            baseRole?: string;
            status?: string;
            permissions?: Record<string, unknown>;
        } | null;

        const enrichedUser: JwtPayload = {
            ...verifiedToken,
            role: isUserExist.role || verifiedToken.role,
            vendor: isUserExist.vendor ? String(isUserExist.vendor) : verifiedToken.vendor,
            branch: isUserExist.branch ? String(isUserExist.branch) : verifiedToken.branch,
            branches: Array.isArray(isUserExist.branches)
                ? isUserExist.branches.map((b) => String(b))
                : verifiedToken.branches,
            customRole: customRoleObj?._id ? String(customRoleObj._id) : undefined,
            customRolePermissions:
                customRoleObj && customRoleObj.status !== "Inactive"
                    ? customRoleObj.permissions
                    : undefined,
            userPermissions: isUserExist.permissions,
        };

        req.user = enrichedUser;
        req.tenant = resolveTenantScope(enrichedUser, extractTenantInput(req));
        next()

    } catch (error) {
        // eslint-disable-next-line no-console
        console.log("jwt error", error);
        next(error)
    }
}