import { defineEventHandler } from 'h3'
import type { DeleteEventResponse } from '#shared/schemas/event'
import { deleteEvent } from '../../services/eventService'
import { requireTeacher } from '../../utils/auth'
import { parsePositiveIntParam } from '../../utils/validation'

export default defineEventHandler(async (event): Promise<DeleteEventResponse> => {
  const actor = await requireTeacher(event)
  const id = parsePositiveIntParam(event, 'id', '行事ID')
  return await deleteEvent(actor, id)
})
