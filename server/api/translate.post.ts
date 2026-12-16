import { translateRequestSchema } from '#shared/schemas/translate'
import { translateText } from '../services/translateService'
import { parseRequestBody } from '../utils/validation'

export default defineEventHandler(async (event) => {
  const input = await parseRequestBody(event, translateRequestSchema)
  return await translateText(input)
})
