import { clerkAccess, participantFolderLinks } from '../server/clerk.js';
import { createFolderHandlers } from '../server/participant-folders.js';

export default createFolderHandlers({
  ...clerkAccess,
  getLink: participantFolderLinks.get,
});
