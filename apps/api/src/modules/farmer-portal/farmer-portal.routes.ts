import { Router } from "express";
import {
  self,
  bookingOptions,
  createRequest,
  updateRequest,
  deleteRequest,
} from "./farmer-portal.controller.js";
export const router = Router()
  .get("/farmer-portal", self)
  .get("/farmer-portal/booking-options", bookingOptions)
  .post("/farmer-portal/requests", createRequest)
  .patch("/farmer-portal/requests/:id", updateRequest)
  .delete("/farmer-portal/requests/:id", deleteRequest);
