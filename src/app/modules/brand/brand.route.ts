import { Router } from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { BrandController } from "./brand.controller";
import { createBrandZodSchema, updateBrandZodSchema } from "./brand.validation";

const router = Router();
const brandUpload = createMulterUpload("brands");

router.get("/", optionalAuth, BrandController.getAllBrands);
router.get("/:slug", optionalAuth, BrandController.getSingleBrand);

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "create"),
    brandUpload.single("file"),
    validateRequest(createBrandZodSchema),
    BrandController.createBrand
);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "edit"),
    brandUpload.single("file"),
    validateRequest(updateBrandZodSchema),
    BrandController.updateBrand
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "delete"),
    BrandController.deleteBrand
);

export const BrandRoutes = router;
