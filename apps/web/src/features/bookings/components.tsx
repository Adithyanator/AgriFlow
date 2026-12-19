import type { FeatureOptions } from "@/config/pages";

export const options: FeatureOptions = {
  label: "Booking Management",
  ...{ detail: { "/bookings": "/bookings/" } },
};
