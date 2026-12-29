import { isAllowedOrigin, jsonResponse, optionsResponse } from "../_shared/http.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return optionsResponse(req);
  if (!isAllowedOrigin(req)) return jsonResponse(req, { error: "Origin not allowed" }, 403);
  return jsonResponse(req, { error: "This verification endpoint is no longer available" }, 410);
});
