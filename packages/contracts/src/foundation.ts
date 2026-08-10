import { z } from "zod";

export const noQueryParametersSchema = z.object({}).strict();
export type NoQueryParameters = z.infer<typeof noQueryParametersSchema>;

export const emptyRequestBodySchema = z.object({}).strict();
export type EmptyRequestBody = z.infer<typeof emptyRequestBodySchema>;
