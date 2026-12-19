import { Router } from "express";
import { self } from "./farmer-portal.controller.js";
export const router = Router().get("/farmer-portal", self);
