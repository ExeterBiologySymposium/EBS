import { authenticateClerk } from '../server/clerk-config.js';
import { participantFolderLinks } from '../server/clerk.js';
import { logUnexpected } from '../server/http.js';
import { adminResponse, createAdminHandlers } from '../server/orgs/handlers.js';
import { organizationRuntime } from '../server/orgs/runtime.js';
import { OrganizationProblem } from '../server/orgs/types.js';

export const maxDuration = 60;
// Built on the first request that finds a complete configuration, then reused. Until then every
// request re-reads the configuration and answers 503 'configuration' on its own.
let handlers: ReturnType<typeof createAdminHandlers> | undefined;
export default {
  async fetch(request: Request): Promise<Response> {
    try {
      if (!handlers) {
        const { service, config } = organizationRuntime();
        handlers = createAdminHandlers({ authenticate: authenticateClerk, service, teamId: config.teamId, folderLinks: participantFolderLinks });
      }
      return await handlers.fetch(request);
    } catch (error) {
      if (!(error instanceof OrganizationProblem)) logUnexpected('team-admin.configuration', error);
      return adminResponse(503, { state: 'configuration' });
    }
  },
};
