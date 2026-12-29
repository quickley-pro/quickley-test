const allowedOrigins = new Set([
  "https://quickley.net",
  "https://www.quickley.net",
  "https://quickley.vercel.app",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://127.0.0.1:8080",
  "http://127.0.0.1:5173",
]);

const quickleyVercelPreviewOrigin = /^https:\/\/quickley-[a-z0-9-]+-quickley\.vercel\.app$/;

function isAllowedOriginValue(origin: string): boolean {
  return allowedOrigins.has(origin) || quickleyVercelPreviewOrigin.test(origin);
}

export function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.get("Origin");
  return !origin || isAllowedOriginValue(origin);
}

function headersFor(req: Request): HeadersInit {
  const origin = req.headers.get("Origin");
  return {
    ...(origin && isAllowedOriginValue(origin) ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    Vary: "Origin",
  };
}

export function jsonResponse(
  req: Request,
  body: Record<string, unknown>,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headersFor(req), ...extraHeaders },
  });
}

export function optionsResponse(req: Request): Response {
  return new Response(null, {
    status: isAllowedOrigin(req) ? 204 : 403,
    headers: headersFor(req),
  });
}
