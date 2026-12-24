import { z } from "zod";

const radiusSchema = z.coerce.number().finite().min(200).max(10_000).optional();

export const analyzeRequestSchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
  radiusM: radiusSchema,
  name: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
});

export const assessRequestSchema = analyzeRequestSchema.extend({
  categoryId: z.string().trim().min(1).max(60),
  assumptions: z
    .object({
      rent: z.coerce.number().finite().min(0).max(1_000_000_000).optional(),
      ticket: z.coerce.number().finite().min(1).max(100_000_000).optional(),
      customersPerDay: z.coerce.number().finite().min(0).max(1_000_000).optional(),
      investment: z.coerce.number().finite().min(0).max(10_000_000_000).optional(),
    })
    .optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(160),
});

export const reverseQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
});

export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;
export type AssessRequest = z.infer<typeof assessRequestSchema>;
