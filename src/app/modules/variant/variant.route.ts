import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { VariantController } from "./variant.controller";
import { createVariantZodSchema, updateVariantZodSchema } from "./variant.validation";

const router = Router();

router.get("/", optionalAuth, VariantController.getAllVariants);
router.get("/:id", optionalAuth, VariantController.getSingleVariant);

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "create"),
    validateRequest(createVariantZodSchema),
    VariantController.createVariant
);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "edit"),
    validateRequest(updateVariantZodSchema),
    VariantController.updateVariant
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "delete"),
    VariantController.deleteVariant
);

export const VariantRoutes = router;
