import { z } from "zod";

export const geoMetaSchema = z.object({
  heading: z.number().min(0).max(360),
  speed: z.number().nonnegative(),
  accuracy: z.number().nonnegative(),
  sequence: z.number().int().nonnegative(),
  timestamp: z.number().int().nonnegative(),
});

export const geoCoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const locationSchema = geoCoordinatesSchema.merge(geoMetaSchema);

export type GeoCoordinates = z.infer<typeof geoCoordinatesSchema>;
export type Location = z.infer<typeof locationSchema>;
