import express from "express";
import { multerUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { Role } from "../user/user.interface";
import { ProductController } from "./product.controller";

const router = express.Router();

router.get("/", optionalAuth, ProductController.getAllProducts);
router.get("/related/:slug", optionalAuth, ProductController.getRelatedProducts);
router.get("/:slug", optionalAuth, ProductController.getSingleProduct);

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    multerUpload.array("files"),
    ProductController.createProduct
);

router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    multerUpload.array("files"),
    ProductController.updateProduct
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    ProductController.deleteProduct
);

export const ProductRoutes = router;