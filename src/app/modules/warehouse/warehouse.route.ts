import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { WarehouseController } from "./warehouse.controller";
import { createWarehouseZodSchema, updateWarehouseZodSchema } from "./warehouse.validation";

const router = Router();

router.get(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Product Management", "view"),
    WarehouseController.getAllWarehouses
);

router.get(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Product Management", "view"),
    WarehouseController.getSingleWarehouse
);

router.post(
    "/create",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "create"),
    validateRequest(createWarehouseZodSchema),
    WarehouseController.createWarehouse
);

router.patch(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "edit"),
    validateRequest(updateWarehouseZodSchema),
    WarehouseController.updateWarehouse
);

router.delete(
    "/:id",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "delete"),
    WarehouseController.deleteWarehouse
);

export const WarehouseRoutes = router;
