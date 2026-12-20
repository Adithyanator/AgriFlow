import { Router } from "express";
import {
  self,
  summary,
  bookingOptions,
  createRequest,
  updateRequest,
  deleteRequest,
  rentalsCatalog,
} from "./farmer-portal.controller.js";
export const router = Router()
  .get("/farmer-portal", self)
  .get("/farmer-portal/summary", summary)
  .get("/farmer-portal/booking-options", bookingOptions)
  .get("/farmer-portal/rentals", rentalsCatalog)
  .post("/farmer-portal/requests", createRequest)
  .patch("/farmer-portal/requests/:id", updateRequest)
  .delete("/farmer-portal/requests/:id", deleteRequest);
