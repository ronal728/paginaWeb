import { next } from "@vercel/functions";
import { gate } from "./lib/dashboard-auth.mjs";
export const config = { matcher: ["/dashboard/:path*", "/api/monitoring/:path*", "/api/monitoring.js", "/api/auth/:path*"], runtime: "nodejs" };
export default async function middleware(request) {
 const response = await gate(request);
 return response || next();
}
