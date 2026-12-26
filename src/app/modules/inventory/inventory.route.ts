import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { InventoryController } from "./inventory.controller";
import { adjustStockZodSchema, transferStockZodSchema } from "./inventory.validation";

const router = Router();

router.get(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Product Management", "view"),
    InventoryController.getInventoryList
);

router.get(
    "/low-stock",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Product Management", "view"),
    InventoryController.getLowStockAlerts
);

router.get(
    "/movements",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER, Role.STAFF),
    checkPermission("Product Management", "view"),
    InventoryController.getInventoryMovements
);

router.post(
    "/adjust",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "edit"),
    validateRequest(adjustStockZodSchema),
    InventoryController.adjustStock
);

router.post(
    "/transfer",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "edit"),
    validateRequest(transferStockZodSchema),
    InventoryController.transferStock
);

export const InventoryRoutes = router;
