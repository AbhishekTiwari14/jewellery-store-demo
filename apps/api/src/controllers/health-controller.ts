import type { ApiSuccess } from "@jewellery/contracts";
import type { RequestHandler } from "express";

type ServiceStatus = Readonly<{
  service: "api";
  status: "ok" | "ready";
}>;

function sendServiceStatus(
  status: ServiceStatus["status"],
): RequestHandler {
  return (_request, response) => {
    const body: ApiSuccess<ServiceStatus> = {
      success: true,
      data: {
        service: "api",
        status,
      },
    };

    response.status(200).json(body);
  };
}

export const getHealth = sendServiceStatus("ok");
export const getReadiness = sendServiceStatus("ready");
