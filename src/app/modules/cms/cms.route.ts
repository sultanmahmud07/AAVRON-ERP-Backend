import { Router } from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { checkPermission } from "../../middlewares/checkPermission";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { CmsController } from "./cms.controller";
import { upsertCmsZodSchema } from "./cms.validation";

const router = Router();
const cmsUpload = createMulterUpload("cms");

router.get("/", optionalAuth, CmsController.getCms);

router.post(
    "/upload",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "create"),
    cmsUpload.single("file"),
    CmsController.uploadCmsImage
);

router.put(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "edit"),
    validateRequest(upsertCmsZodSchema),
    CmsController.upsertCms
);

router.patch(
    "/",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    checkPermission("Category Management", "edit"),
    validateRequest(upsertCmsZodSchema),
    CmsController.upsertCms
);

export const CmsRoutes = router;
