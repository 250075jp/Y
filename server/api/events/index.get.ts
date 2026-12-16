import { defineEventHandler } from 'h3'
import type { EventListResponse } from '#shared/schemas/event'
import { listEvents } from '../../services/eventService'

export default defineEventHandler(async (): Promise<EventListResponse> => {
  return await listEvents()
})
