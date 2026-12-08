// Request shapes for /notifications, checked at the edge (see shared/validation.ts).
// Required fields and business rules stay in service.ts and rules.ts.
import { body, cursorParam, limitParam, query, text } from '../shared/validation';

const message = {
  title: text(200).optional(),
  message: text(2000).optional(),
  type: text(40).optional(),
  referenceId: text(200).nullable().optional(),
};

export const broadcastBody = body({ ...message, recipients: text(40).optional() });
export const sendToUserBody = body({ ...message, userId: text(200).optional() });
export const pushTokenBody = body({ expoPushToken: text(300).optional() });

export const listQuery = query({
  limit: limitParam.optional(),
  lastKey: cursorParam.optional(),
  unreadOnly: text(10).optional(),
});
