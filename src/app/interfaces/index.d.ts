import { JwtPayload } from "jsonwebtoken";
import { ITenantScope } from "../utils/tenantScope";

declare global {
    namespace Express {
        interface Request {
            user: JwtPayload;
            tenant?: ITenantScope;
        }
    }
}
