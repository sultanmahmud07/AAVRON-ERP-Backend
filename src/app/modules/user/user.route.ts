import { Router } from "express";
import { checkAuth } from "../../middlewares/checkAuth";
import { optionalAuth } from "../../middlewares/optionalAuth";
import { validateRequest } from "../../middlewares/validateRequest";
import { UserControllers } from "./user.controller";
import { Role } from "./user.interface";
import { createTeamMemberZodSchema, updateUserZodSchema } from "./user.validation";

const router = Router()

router.post("/register", optionalAuth, UserControllers.createUser)
router.post(
    "/create-member",
    checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR, Role.BRANCH_MANAGER),
    validateRequest(createTeamMemberZodSchema),
    UserControllers.createTeamMember
)
router.get("/all-users", checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR, Role.BRANCH_MANAGER), UserControllers.getAllUsers)
router.get("/me", checkAuth(...Object.values(Role)), UserControllers.getMe)
router.get("/:id", checkAuth(Role.ADMIN, Role.SUPER_ADMIN, Role.VENDOR), UserControllers.getSingleUser)
router.patch("/:id", validateRequest(updateUserZodSchema), checkAuth(...Object.values(Role)), UserControllers.updateUser)
router.delete("/:id", checkAuth(Role.SUPER_ADMIN, Role.ADMIN, Role.VENDOR), UserControllers.deleteUser)
// /api/v1/user/:id
export const UserRoutes = router