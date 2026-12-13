import type { AccessDependencies } from './access.js';
import { logUnexpected, privateJson } from './http.js';
import { OrganizationProblem } from './orgs/types.js';
import { validFolderLink } from '../src/folder-link.js';

export type ResearchDocumentResult =
  | { state: 'custom'; folderUrl: string }
  | { state: 'empty' | 'unavailable' | 'signed-out' | 'forbidden' };

export function createFolderHandlers(dependencies: Pick<AccessDependencies, 'authenticate' | 'membership'> & {
  getLink(userId: string): Promise<string | null>;
}) {
  return { async fetch(request: Request): Promise<Response> {
    const respond = (status: number, value: ResearchDocumentResult) => privateJson(status, value);
    if (request.method !== 'GET') return privateJson(405, { state: 'method-not-allowed' }, { Allow: 'GET' });
    try {
      const userId = await dependencies.authenticate(request);
      if (!userId) return respond(401, { state: 'signed-out' });
      if (await dependencies.membership(userId) !== 'accepted') return respond(403, { state: 'forbidden' });
      const folderUrl = validFolderLink(await dependencies.getLink(userId));
      return respond(200, folderUrl ? { state: 'custom', folderUrl } : { state: 'empty' });
    } catch (error) {
      // Disabled organization pools are an expected configuration state; log anything else.
      if (!(error instanceof OrganizationProblem)) logUnexpected('participant-folder', error);
      return respond(503, { state: 'unavailable' });
    }
  } };
}
