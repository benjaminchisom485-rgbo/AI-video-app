import { randomUUID } from 'node:crypto'
import { and, count, desc, eq, gte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { ensureVideosTable } from '@/lib/db/ensure-schema'
import { FREE_VIDEO_LIMIT, videos } from '@/lib/db/schema'
import { getSubscription, logPaymentEvent } from '@/lib/payments'

export type VideoRow = typeof videos.$inferSelect

export type RenderEntitlement = {
  canRender: boolean
  freeRemaining: number
  hasActivePass: boolean
}

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 6

export const VIDEO_STYLES = {
  cinematic: 'cinematic film look, dramatic lighting, shallow depth of field',
  anime: 'anime style, vibrant colors, detailed animation',
  realistic: 'photorealistic, natural lighting, handheld camera feel',
  retro: 'retro 80s VHS aesthetic, film grain, analog colors',
  dreamy: 'dreamy soft focus, ethereal glow, pastel palette',
} as const

export type VideoStyle = keyof typeof VIDEO_STYLES

// The model renders a scene segment of a few seconds; longer picks play that
// segment on repeat to fill the chosen length.
export const VIDEO_DURATIONS = [2, 4, 8, 15, 30, 60, 300, 1200] as const

export function isValidStyle(value: string): value is VideoStyle {
  return value in VIDEO_STYLES
}

export async function getRenderEntitlement(userId: string): Promise<RenderEntitlement> {
  await ensureVideosTable()
  const [subscription, freeUsed] = await Promise.all([
    getSubscription(userId),
    countFreeVideos(userId),
  ])

  const now = new Date()
  const hasActivePass = Boolean(
    subscription && new Date(subscription.expiresAt).getTime() > now.getTime(),
  )

  return {
    canRender: hasActivePass || freeUsed < FREE_VIDEO_LIMIT,
    freeRemaining: Math.max(0, FREE_VIDEO_LIMIT - freeUsed),
    hasActivePass,
  }
}

async function countFreeVideos(userId: string) {
  const [row] = await db
    .select({ value: count() })
    .from(videos)
    .where(and(eq(videos.userId, userId), eq(videos.billingSource, 'free')))
  return Number(row?.value ?? 0)
}

export async function listVideosForUser(userId: string, limit = 30) {
  await ensureVideosTable()
  return db
    .select()
    .from(videos)
    .where(eq(videos.userId, userId))
    .orderBy(desc(videos.createdAt))
    .limit(limit)
}

export async function createVideo(input: {
  userId: string
  prompt: string
  durationSeconds: number
  style: VideoStyle
}) {
  await ensureVideosTable()
  const entitlement = await getRenderEntitlement(input.userId)
  if (!entitlement.canRender) {
    return { video: null, reason: 'quota_exhausted' as const }
  }

  const recent = await db
    .select({ value: count() })
    .from(videos)
    .where(and(eq(videos.userId, input.userId), gte(videos.createdAt, new Date(Date.now() - RATE_LIMIT_WINDOW_MS))))
  if (Number(recent[0]?.value ?? 0) >= RATE_LIMIT_MAX) {
    return { video: null, reason: 'rate_limited' as const }
  }

  const subscription = await getSubscription(input.userId)
  const hasActivePass = Boolean(
    subscription && new Date(subscription.expiresAt).getTime() > new Date().getTime(),
  )
  const billingSource = hasActivePass ? 'pass' : 'free'

  const [video] = await db
    .insert(videos)
    .values({
      id: randomUUID(),
      userId: input.userId,
      prompt: input.prompt,
      billingSource,
      durationSeconds: input.durationSeconds,
      style: input.style,
      status: 'rendering',
    })
    .returning()

  await logPaymentEvent(input.userId, 'video_created', 'studio', {
    videoId: video.id,
    billingSource,
  })

  return { video, reason: null }
}
