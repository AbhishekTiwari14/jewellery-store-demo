export function GET(): Response {
  return Response.json(
    { service: "admin", status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
