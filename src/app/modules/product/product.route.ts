import express from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { ProductController } from "./product.controller";
import { createProductZodSchema, updateProductZodSchema } from "./product.validation";

const router = express.Router();
const productUpload = createMulterUpload("products");

router.get("/", optionalAuth, ProductController.getAllProducts);
router.get("/related/:slug", optionalAuth, ProductController.getRelatedProducts);
router.get("/:slug", optionalAuth, ProductController.getSingleProduct);

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "create"),
    productUpload.array("files", 10),
    validateRequest(createProductZodSchema),
    ProductController.createProduct
);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "edit"),
    productUpload.array("files", 10),
    validateRequest(updateProductZodSchema),
    ProductController.updateProduct
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Product Management", "delete"),
    ProductController.deleteProduct
);

export const ProductRoutes = router;
