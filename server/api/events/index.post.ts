import { defineEventHandler, setResponseStatus } from 'h3'
import {
  createEventRequestSchema,
  type EventItem,
} from '#shared/schemas/event'
import { createEvent } from '../../services/eventService'
import { requireTeacher } from '../../utils/auth'
import { parseRequestBody } from '../../utils/validation'

export default defineEventHandler(async (event): Promise<EventItem> => {
  const actor = await requireTeacher(event)
  const input = await parseRequestBody(event, createEventRequestSchema)
  const created = await createEvent(actor, input)
  setResponseStatus(event, 201)
  return created
})
