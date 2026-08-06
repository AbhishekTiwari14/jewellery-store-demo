import express from "express";

type HealthResponse = Readonly<{
  service: "api";
  status: "ok";
}>;

export const app = express();

app.get("/health", (_request, response) => {
  const health: HealthResponse = {
    service: "api",
    status: "ok",
  };

  response.status(200).json(health);
});
