import { createError } from 'h3'
import type {
  CreateEventRequest,
  DeleteEventResponse,
  EventItem,
  EventListResponse,
} from '#shared/schemas/event'
import type { User } from '#shared/schemas/user'
import {
  type EventRepository,
  eventRepository,
} from '../repositories/eventRepository'
import {
  assertCanCreateEvent,
  assertCanDeleteEvent,
} from './authorizationService'

export interface EventServiceDeps {
  repository?: EventRepository
}

function createInternalServerError() {
  return createError({
    statusCode: 500,
    statusMessage: 'Internal Server Error',
    message: 'サーバー内部でエラーが発生しました',
    data: {
      code: 'INTERNAL_ERROR',
    },
  })
}

function createEventNotFoundError() {
  return createError({
    statusCode: 404,
    statusMessage: 'Not Found',
    message: '指定された行事が見つかりませんでした',
    data: {
      code: 'EVENT_NOT_FOUND',
    },
  })
}

export async function listEvents(
  deps?: EventServiceDeps,
): Promise<EventListResponse> {
  const repository = deps?.repository ?? eventRepository
  try {
    const items = await repository.findAll()
    return { items }
  }
  catch (err) {
    console.error('[eventService] Failed to list events:', err)
    throw createInternalServerError()
  }
}

export async function getEventById(
  id: number,
  deps?: EventServiceDeps,
): Promise<EventItem> {
  const repository = deps?.repository ?? eventRepository
  let event: EventItem | null
  try {
    event = await repository.findById(id)
  }
  catch (err) {
    console.error('[eventService] Failed to get event by id:', err)
    throw createInternalServerError()
  }

  if (!event) {
    throw createEventNotFoundError()
  }

  return event
}

export async function createEvent(
  actor: User,
  input: CreateEventRequest,
  deps?: EventServiceDeps,
): Promise<EventItem> {
  assertCanCreateEvent(actor)

  const repository = deps?.repository ?? eventRepository
  try {
    return await repository.create({
      authorId: actor.id,
      title: input.title,
      eventDate: input.eventDate,
      startTime: input.startTime,
      endTime: input.endTime,
      location: input.location,
      description: input.description,
    })
  }
  catch (err) {
    console.error('[eventService] Failed to create event:', err)
    throw createInternalServerError()
  }
}

export async function deleteEvent(
  actor: User,
  id: number,
  deps?: EventServiceDeps,
): Promise<DeleteEventResponse> {
  assertCanDeleteEvent(actor)

  const repository = deps?.repository ?? eventRepository
  let deleted: boolean
  try {
    deleted = await repository.deleteById(id)
  }
  catch (err) {
    console.error('[eventService] Failed to delete event:', err)
    throw createInternalServerError()
  }

  if (!deleted) {
    throw createEventNotFoundError()
  }

  return { deletedId: id }
}
