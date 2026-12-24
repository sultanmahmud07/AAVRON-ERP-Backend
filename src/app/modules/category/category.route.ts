import { Router } from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { CategoryController } from "./category.controller";
import { createCategorySchema, updateCategorySchema } from "./category.validation";

const router = Router();
const categoryUpload = createMulterUpload("categories");

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "create"),
    categoryUpload.single("file"),
    validateRequest(createCategorySchema),
    CategoryController.createCategory
);

router.get("/", optionalAuth, CategoryController.getAllCategories);
router.get("/:slug", optionalAuth, CategoryController.getSingleCategory);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "edit"),
    categoryUpload.single("file"),
    validateRequest(updateCategorySchema),
    CategoryController.updateCategory
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "delete"),
    CategoryController.deleteCategory
);

export const CategoryRoutes = router;