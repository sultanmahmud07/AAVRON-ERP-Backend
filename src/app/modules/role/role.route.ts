import express from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { RoleController } from "./role.controller";
import { createRoleZodSchema, updateRoleZodSchema } from "./role.validation";

const router = express.Router();

router.get(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    RoleController.getAllRoles
);

router.get(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    RoleController.getSingleRole
);

router.post(
    "/create",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR),
    validateRequest(createRoleZodSchema),
    RoleController.createRole
);

router.patch(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR),
    validateRequest(updateRoleZodSchema),
    RoleController.updateRole
);

router.delete(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR),
    RoleController.deleteRole
);

export const RoleRoutes = router;
