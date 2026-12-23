import { NextFunction, Request, Response } from "express";
import { JwtPayload } from "jsonwebtoken";
import { envVars } from "../config/env";
import { IsActive } from "../modules/user/user.interface";
import { User } from "../modules/user/user.model";
import { verifyToken } from "../utils/jwt";
import { extractTenantInput, resolveTenantScope } from "../utils/tenantScope";

export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const rawToken = req.headers.authorization || req.cookies?.accessToken;
        const accessToken = rawToken?.startsWith("Bearer ") ? rawToken.split(" ")[1] : rawToken;

        if (accessToken) {
            try {
                const verifiedToken = verifyToken(accessToken, envVars.JWT_ACCESS_SECRET) as JwtPayload;
                const isUserExist = await User.findOne({ email: verifiedToken.email });
                if (isUserExist && isUserExist.isActive === IsActive.ACTIVE && !isUserExist.isDeleted) {
                    req.user = {
                        ...verifiedToken,
                        vendor: isUserExist.vendor ? String(isUserExist.vendor) : verifiedToken.vendor,
                        branch: isUserExist.branch ? String(isUserExist.branch) : verifiedToken.branch,
                        branches: Array.isArray(isUserExist.branches)
                            ? isUserExist.branches.map((b) => String(b))
                            : verifiedToken.branches,
                    };
                }
            } catch {
                // If token is invalid or expired, continue gracefully as guest checkout
            }
        }
        try {
            req.tenant = resolveTenantScope(req.user, extractTenantInput(req));
        } catch {
            req.tenant = resolveTenantScope(undefined, extractTenantInput(req));
        }
        next();
    } catch (error) {
        next(error);
    }
};
