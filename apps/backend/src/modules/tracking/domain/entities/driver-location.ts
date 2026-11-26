import { geoCoordinatesSchema, geoMetaSchema } from "@cicify/shared-types";
import { z } from "zod";

export const driverLocationSchema = geoMetaSchema.extend({
  driverId: z.string().min(1),
  cell: z.string().min(1),
  coordinates: geoCoordinatesSchema
});

export type DriverLocation = z.infer<typeof driverLocationSchema>;

 