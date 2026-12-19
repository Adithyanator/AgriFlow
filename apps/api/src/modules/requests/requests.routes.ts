import { Router } from "express";
import { resource } from "../../lib/resources.js";
import { requests, create } from "./requests.controller.js";
import { upload } from "../../lib/uploads.js";
export const router = Router();
router.use(resource("requests", requests, [upload.single("audio"), create]));
