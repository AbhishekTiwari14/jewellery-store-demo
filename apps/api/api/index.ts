import type { Request, Response } from "express";

import { app } from "../src/app.js";
import { connectToDatabase } from "../src/db/connection.js";

export default async function handler(
  request: Request,
  response: Response,
): Promise<void> {
  await connectToDatabase();
  app(request, response);
}
