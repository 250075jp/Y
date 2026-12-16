import { defineEventHandler } from 'h3'
import type { EventItem } from '#shared/schemas/event'
import { getEventById } from '../../services/eventService'
import { parsePositiveIntParam } from '../../utils/validation'

export default defineEventHandler(async (event): Promise<EventItem> => {
  const id = parsePositiveIntParam(event, 'id', '行事ID')
  return await getEventById(id)
})
