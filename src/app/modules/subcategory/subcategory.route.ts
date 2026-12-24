import { Router } from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { SubcategoryController } from "./subcategory.controller";
import { createSubcategorySchema, updateSubcategorySchema } from "./subcategory.validation";

const router = Router();
const subcategoryUpload = createMulterUpload("subcategories");

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "create"),
    subcategoryUpload.single("file"),
    validateRequest(createSubcategorySchema),
    SubcategoryController.createSubcategory
);

router.get("/", optionalAuth, SubcategoryController.getAllSubcategories);
router.get("/:slug", optionalAuth, SubcategoryController.getSingleSubcategory);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "edit"),
    subcategoryUpload.single("file"),
    validateRequest(updateSubcategorySchema),
    SubcategoryController.updateSubcategory
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "delete"),
    SubcategoryController.deleteSubcategory
);

export const SubcategoryRoutes = router;
