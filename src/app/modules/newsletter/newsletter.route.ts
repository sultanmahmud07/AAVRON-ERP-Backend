import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { Role } from "../user/user.interface";
import { NewsletterController } from "./newsletter.controller";
import { subscribeNewsletterZodSchema, unsubscribeNewsletterZodSchema } from "./newsletter.validation";

const router = Router();

// Public subscription endpoints
router.post(
    "/subscribe",
    optionalAuth,
    validateRequest(subscribeNewsletterZodSchema),
    NewsletterController.subscribe
);

router.post(
    "/",
    optionalAuth,
    validateRequest(subscribeNewsletterZodSchema),
    NewsletterController.subscribe
);

router.post(
    "/unsubscribe",
    validateRequest(unsubscribeNewsletterZodSchema),
    NewsletterController.unsubscribe
);

// Admin & Vendor/Branch manager endpoints
router.get(
    "/stats",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    NewsletterController.getNewsletterStats
);

router.get(
    "/",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    NewsletterController.getAllSubscribers
);

router.delete(
    "/:id",
    checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    NewsletterController.deleteSubscriber
);

export const NewsletterRoutes = router;
