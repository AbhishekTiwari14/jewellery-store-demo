import { z } from "zod";

export const noQueryParametersSchema = z.object({}).strict();
export type NoQueryParameters = z.infer<typeof noQueryParametersSchema>;
