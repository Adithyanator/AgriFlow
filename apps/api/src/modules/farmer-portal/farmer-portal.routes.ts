import { Router } from "express";
import { self, bookingOptions, createRequest } from "./farmer-portal.controller.js";
export const router = Router()
  .get("/farmer-portal", self)
  .get("/farmer-portal/booking-options", bookingOptions)
  .post("/farmer-portal/requests", createRequest);
