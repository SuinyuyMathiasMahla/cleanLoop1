// Request shapes for /tasks, checked at the edge (see shared/validation.ts). Required
// fields and business rules stay in service.ts and rules.ts, with their own messages.
import { z } from 'zod';
import { body, cursorParam, idList, limitParam, query, text } from '../shared/validation';

const isoDate = text(64);

const taskFields = {
  title: text(200).optional(),
  description: text().optional(),
  reportIds: idList.optional(),
  crewLeadId: text(200).optional(),
  crewIds: idList.optional(),
  crewMemberIds: idList.optional(),
  scheduledAt: isoDate.optional(),
  dueAt: isoDate.nullable().optional(),
  notes: text().optional(),
  priority: text(20).optional(),
};

export const createTaskBody = body(taskFields);
export const updateTaskBody = body(taskFields);

export const setStatusBody = body({
  status: text(40),
  reason: text(2000).optional(),
  evidencePhotoKeys: z.array(text(500)).max(20).optional(),
  // Each entry is checked by rules.checkCompanionAttendance, with its own message
  companionAttendance: z.array(z.unknown()).max(10).optional(),
});

export const deleteEvidenceBody = body({ key: text(500) });

export const listTasksQuery = query({
  status: text(40).optional(),
  limit: limitParam.optional(),
  lastKey: cursorParam.optional(),
});

export const evidenceUploadQuery = query({
  contentType: text(100).optional(),
  filename: text(300).optional(),
});
