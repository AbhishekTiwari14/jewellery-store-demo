import type { ApiSuccess, DemoResetResult, DemoSimulationBody, DemoSimulationResult } from "@jewellery/contracts";
import type { Request, RequestHandler } from "express";

import { asyncHandler } from "../middleware/async-handler.js";
import { getValidatedRequestInput } from "../middleware/validate-request.js";
import type { DemoSimulationServicePort } from "../services/demo-simulation-service.js";

function principal(request: Request) { if (request.adminPrincipal === undefined) throw new Error("Authenticated admin principal is unavailable."); return request.adminPrincipal; }

export function createGetDemoStatus(service: DemoSimulationServicePort): RequestHandler { return asyncHandler(async (request, response) => { const data = await service.getStatus(principal(request)); response.status(200).json({ data, success: true } satisfies ApiSuccess<typeof data>); }); }
export function createRunDemoSimulation(service: DemoSimulationServicePort): RequestHandler { return asyncHandler(async (request, response) => { const data: DemoSimulationResult = await service.simulate(principal(request), getValidatedRequestInput<DemoSimulationBody>(request, "body")); response.status(201).json({ data, success: true } satisfies ApiSuccess<typeof data>); }); }
export function createResetDemoSimulation(service: DemoSimulationServicePort): RequestHandler { return asyncHandler(async (request, response) => { const data: DemoResetResult = await service.reset(principal(request)); response.status(200).json({ data, success: true } satisfies ApiSuccess<typeof data>); }); }
