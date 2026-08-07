import express, { type RequestHandler } from "express";

export const razorpayRawBodyParser: RequestHandler = express.raw({
  limit: "256kb",
  type: "application/json",
});
