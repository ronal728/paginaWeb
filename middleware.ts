import { next } from "@vercel/functions";
import { gate } from "./lib/dashboard-users.cjs";
export const config = { matcher: ["/dashboard/:path*", "/api/monitoring/:path*", "/api/monitoring.js", "/api/auth/:path*"], runtime: "nodejs" };
export default async function middleware(request) {
 const response = await gate(request);
 if (response) return response;
 const path = new URL(request.url).pathname;
 return /(?:^\/dashboard\/?$|\.html$|^\/api\/)/i.test(path) ? next({headers:{"Cache-Control":"private, no-store"}}) : next();
}
