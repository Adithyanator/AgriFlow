import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { authorize } from "../../middleware/auth.js";
import { users, listDetailed, create, update } from "./users.controller.js";

export const router = Router();
router.get("/users/directory", authorize("users"), listDetailed);
router.patch("/users/:id", authorize("users", true), update);
router.use(resource("users", users, [create]));
