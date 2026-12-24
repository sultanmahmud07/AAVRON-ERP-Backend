import express from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { BlogController } from "./blog.controller";
import { createBlogZodSchema, updateBlogZodSchema } from "./blog.validation";

const router = express.Router();
const blogUpload = createMulterUpload("blogs");
router.get("/", optionalAuth, BlogController.getAllBlog);

router.post(
    "/create",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    blogUpload.single("file"),
    validateRequest(createBlogZodSchema),
    BlogController.createBlog
);

router.get(
    "/:slug",
    optionalAuth,
    BlogController.getSingleBlog
);
router.patch(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
     blogUpload.single("file"),
    validateRequest(updateBlogZodSchema),
    BlogController.updateBlog
);

router.delete("/:id", checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER), BlogController.deleteBlog);




export const BlogRoutes = router