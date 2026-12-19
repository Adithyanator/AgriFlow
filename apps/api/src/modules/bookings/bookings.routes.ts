import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { bookings, queue } from "./bookings.controller.js";

export const router = Router();
router.use(resource("bookings", bookings));
router.use(resource("queue", queue));
