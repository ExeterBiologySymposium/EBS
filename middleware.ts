import { next } from '@vercel/functions';
import { createAccessHandlers } from './server/access.js';
import { clerkAccess } from './server/clerk.js';
import { privateHeaders } from './server/http.js';
import { isProtectedPath, isAccountPath } from './src/access-policy.js';

export const config = { runtime: 'nodejs' };
// Building the handlers reads no configuration; protect() reports configuration errors per request.
const access = createAccessHandlers(clerkAccess);
export default async function middleware(request: Request) {
  const response = await access.protect(request);
  if (response) return response;
  const continuation = next();
  const { pathname } = new URL(request.url);
  if (isProtectedPath(pathname) || isAccountPath(pathname)) {
    for (const [name, value] of Object.entries(privateHeaders)) continuation.headers.set(name, value);
  }
  return continuation;
}
