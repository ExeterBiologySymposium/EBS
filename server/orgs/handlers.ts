import { isJsonRequest, isSameOrigin, logUnexpected, privateJson, readJsonBody } from '../http.js';
import { OrganizationProblem, type Destination } from './types.js';
import type { OrganizationService } from './service.js';
import { validFolderLink } from '../../src/folder-link.js';

export function adminResponse(status: number, value: object) {
  return privateJson(status, value, {
    ...(status === 202 || status === 429 ? { 'Retry-After': '5' } : {}),
    ...(status === 405 ? { Allow: 'GET, POST' } : {}),
  });
}
const readBody = (request: Request) => readJsonBody(request, 4096, status => new OrganizationProblem('invalid-request', status));
const exact = (body: object, fields: string) => Object.keys(body).sort().join(',') === fields;
const emailValue = (email: unknown): email is string => typeof email === 'string' && email.trim().length <= 254 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email.trim());
const userValue = (id: unknown): id is string => typeof id === 'string' && /^user_[a-zA-Z0-9]{1,128}$/.test(id);
const destinationValue = (value: unknown): value is Destination => value === 'pending' || value === 'accepted';
export function createAdminHandlers({ authenticate, service, teamId, folderLinks }: {
  authenticate(request: Request): Promise<string | null>;
  service: OrganizationService;
  teamId: string;
  folderLinks: { get(userId: string): Promise<string | null>; set(userId: string, folderUrl: string | null): Promise<void> };
}) {
  async function requireAccepted(userId: string) {
    if (await service.membership(userId) !== 'accepted') throw new OrganizationProblem('not-accepted', 409);
  }
  return { async fetch(request: Request): Promise<Response> {
    if (!['GET', 'POST'].includes(request.method)) return adminResponse(405, { state: 'method-not-allowed' });
    if (request.method === 'POST') {
      if (!isSameOrigin(request)) return adminResponse(403, { state: 'forbidden' });
      if (!isJsonRequest(request)) return adminResponse(415, { state: 'invalid-request' });
    }
    try {
      const actor = await authenticate(request);
      if (!actor) return adminResponse(401, { state: 'signed-out' });
      if (!await service.isTeam(actor)) return adminResponse(403, { state: 'forbidden' });
      if (request.method === 'GET') {
        const query = new URL(request.url).searchParams;
        if (query.get('action') === 'folder-link') {
          const userId = query.get('userId');
          if ([...query.keys()].sort().join(',') !== 'action,userId' || !userValue(userId)) throw new OrganizationProblem('invalid-request', 400);
          await requireAccepted(userId);
          return adminResponse(200, { folderUrl: await folderLinks.get(userId) });
        }
        if ([...query.keys()].some(key => !['action', 'group', 'cursor'].includes(key))) throw new OrganizationProblem('invalid-request', 400);
        switch (query.get('action')) {
          case 'status': return adminResponse(200, { state: 'allowed', teamOrganizationId: teamId });
          case 'availability': return adminResponse(200, await service.availability());
          case 'invitations': return adminResponse(200, await service.listInvitations(query.get('cursor')));
          case 'members': {
            const group = query.get('group');
            if (destinationValue(group)) return adminResponse(200, await service.listMembers(group, query.get('cursor')));
            break; // Any other group is an invalid request, never another action.
          }
          default: break;
        }
        throw new OrganizationProblem('invalid-request', 400);
      }
      const body = await readBody(request);
      if (body.action === 'folder-link' && exact(body, 'action,folderUrl,userId') && userValue(body.userId)) {
        const folderUrl = validFolderLink(body.folderUrl);
        if (body.folderUrl !== null && !folderUrl) throw new OrganizationProblem('invalid-folder-link', 400);
        await requireAccepted(body.userId);
        await folderLinks.set(body.userId, folderUrl);
        return adminResponse(200, { folderUrl });
      }
      if (body.action === 'lookup' && exact(body, 'action,email') && emailValue(body.email)) return adminResponse(200, await service.lookup(body.email.trim()));
      if (body.action === 'invite' && exact(body, 'action,destination,email') && emailValue(body.email) && destinationValue(body.destination)) return adminResponse(200, await service.invite(body.email.trim(), body.destination, actor));
      if (body.action === 'add' && exact(body, 'action,destination,email,userId') && userValue(body.userId) && emailValue(body.email) && destinationValue(body.destination)) {
        const result = await service.add(body.userId, body.email.trim(), body.destination, actor);
        return adminResponse(200, result);
      }
      if (body.action === 'accept' && exact(body, 'action,userId') && userValue(body.userId)) {
        return adminResponse(200, await service.accept(body.userId, actor));
      }
      throw new OrganizationProblem('invalid-request', 400);
    } catch (error) {
      if (error instanceof OrganizationProblem) return adminResponse(error.status, { state: error.state });
      logUnexpected('team-admin', error);
      return adminResponse(503, { state: 'unavailable' });
    }
  } };
}
