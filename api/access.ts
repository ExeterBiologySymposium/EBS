import { createAccessHandlers } from '../server/access.js';
import { clerkAccess } from '../server/clerk.js';

// Building the handlers reads no configuration; each request reports its own errors.
const handlers = createAccessHandlers(clerkAccess);
export default {
  fetch(request: Request) {
    return request.method === 'POST' ? handlers.enroll(request) : handlers.status(request);
  },
};
