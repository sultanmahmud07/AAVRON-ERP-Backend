/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status-codes";
import { JwtPayload } from "jsonwebtoken";
import AppError from "../errorHelpers/AppError";
import { TPermissionAction } from "../modules/role/role.interface";
import { Role } from "../modules/user/user.interface";

/**
 * Checks granular module permission from user's assigned customRole or per-user overrides.
 * SUPER_ADMIN and VENDOR (company owner) always bypass module restrictions within their tenant.
 * Unassigned ADMIN (platform admin) also bypasses.
 */
export const checkPermission =
    (moduleName: string, action: TPermissionAction) =>
    (req: Request, _res: Response, next: NextFunction) => {
        try {
            const user = req.user as JwtPayload | undefined;
            if (!user) {
                throw new AppError(httpStatus.UNAUTHORIZED, "Authentication required.");
            }

            if (
                user.role === Role.SUPER_ADMIN ||
                user.role === Role.VENDOR ||
                (user.role === Role.ADMIN && !user.vendor)
            ) {
                return next();
            }

            const userOverride = user.userPermissions?.[moduleName]?.[action];
            if (typeof userOverride === "boolean") {
                if (userOverride) return next();
                throw new AppError(
                    httpStatus.FORBIDDEN,
                    `You do not have "${action}" permission for ${moduleName}.`
                );
            }

            const rolePerms = user.customRolePermissions as Record<string, any> | undefined;
            if (rolePerms && rolePerms[moduleName]) {
                if (rolePerms[moduleName][action]) return next();
                throw new AppError(
                    httpStatus.FORBIDDEN,
                    `Your role does not have "${action}" permission for ${moduleName}.`
                );
            }

            // Default fallback for legacy ADMIN/BRANCH_MANAGER accounts without an assigned customRole
            if (user.role === Role.ADMIN) {
                return next();
            }
            if (user.role === Role.BRANCH_MANAGER && action !== "delete") {
                return next();
            }

            throw new AppError(
                httpStatus.FORBIDDEN,
                `Permission denied for ${action} on ${moduleName}.`
            );
        } catch (error) {
            next(error);
        }
    };
