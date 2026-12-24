import { Router } from "express";
import { createMulterUpload } from "../../config/multer.config";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { ReviewController } from "./review.controller";
import { createReviewZodSchema, updateReviewZodSchema } from "./review.validation";

const router = Router();
const reviewUpload = createMulterUpload("reviews");

router.post(
    "/create",
    optionalAuth,
    reviewUpload.array("files"),
    validateRequest(createReviewZodSchema),
    ReviewController.createReview
);

router.get("/product/:productIdOrSlug", ReviewController.getProductReviews);

router.get(
    "/",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    ReviewController.getAllReviews
);

router.patch(
    "/:id",
    optionalAuth,
    validateRequest(updateReviewZodSchema),
    ReviewController.updateReview
);

router.delete(
    "/:id",
    optionalAuth,
    ReviewController.deleteReview
);

export const ReviewRoutes = router;
