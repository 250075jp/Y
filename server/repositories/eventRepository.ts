import { asc, eq } from 'drizzle-orm'
import type { EventItem } from '#shared/schemas/event'
import { type AppDatabase, useDb } from '../db'
import { events, users } from '../db/schema'

export interface CreateEventRecordInput {
  authorId: number
  title: string
  eventDate: string
  startTime: string | null
  endTime: string | null
  location: string | null
  description: string | null
}

export interface EventRepository {
  findAll(): Promise<EventItem[]>
  findById(id: number): Promise<EventItem | null>
  create(input: CreateEventRecordInput): Promise<EventItem>
  deleteById(id: number): Promise<boolean>
}

const eventItemSelect = {
  id: events.id,
  authorId: events.authorId,
  authorName: users.name,
  authorRole: users.role,
  title: events.title,
  eventDate: events.eventDate,
  startTime: events.startTime,
  endTime: events.endTime,
  location: events.location,
  description: events.description,
  createdAt: events.createdAt,
}

export function createEventRepository(db?: AppDatabase): EventRepository {
  const getDb = () => db ?? useDb()

  async function findById(id: number): Promise<EventItem | null> {
    const rows = await getDb()
      .select(eventItemSelect)
      .from(events)
      .innerJoin(users, eq(events.authorId, users.id))
      .where(eq(events.id, id))
      .limit(1)

    return rows[0] ?? null
  }

  return {
    async findAll() {
      return await getDb()
        .select(eventItemSelect)
        .from(events)
        .innerJoin(users, eq(events.authorId, users.id))
        .orderBy(asc(events.eventDate), asc(events.startTime), asc(events.id))
    },

    findById,

    async create(input) {
      const inserted = await getDb()
        .insert(events)
        .values({
          authorId: input.authorId,
          title: input.title,
          eventDate: input.eventDate,
          startTime: input.startTime,
          endTime: input.endTime,
          location: input.location,
          description: input.description,
        })
        .returning({ id: events.id })

      const createdId = inserted[0]?.id
      if (createdId === undefined) {
        throw new Error('Failed to retrieve inserted event id')
      }

      const created = await findById(createdId)
      if (!created) {
        throw new Error(`Failed to load created event: ${createdId}`)
      }

      return created
    },

    async deleteById(id) {
      const deleted = await getDb()
        .delete(events)
        .where(eq(events.id, id))
        .returning({ id: events.id })

      return deleted.length > 0
    },
  }
}

export const eventRepository = createEventRepository()
