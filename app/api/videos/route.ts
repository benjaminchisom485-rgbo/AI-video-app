import { headers } from 'next/headers'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { generateAiVideo, VideoApiError } from '@/lib/ai-video'
import { createVideo, getRenderEntitlement, listVideosForUser } from '@/lib/videos'

export const runtime = 'nodejs'
export const maxDuration = 300

const bodySchema = z.object({
  prompt: z.string().trim().min(3, 'Describe your scene in a few words.').max(600),
})

function serializeVideo(video: {
  id: string
  prompt: string
  billingSource: string
  durationSeconds: number
  status: string
  fileData: string | null
  createdAt: Date
}) {
  return {
    id: video.id,
    prompt: video.prompt,
    billingSource: video.billingSource,
    durationSeconds: video.durationSeconds,
    status: video.status,
    fileData: video.fileData,
    createdAt: video.createdAt,
  }
}

export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return Response.json({ error: 'Please sign in to continue.' }, { status: 401 })
  }

  const [entitlement, videos] = await Promise.all([
    getRenderEntitlement(session.user.id),
    listVideosForUser(session.user.id),
  ])

  return Response.json(
    { entitlement, videos: videos.map(serializeVideo) },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}

export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) {
    return Response.json({ error: 'Please sign in to continue.' }, { status: 401 })
  }

  let json: unknown
  try {
    json = await req.json()
  } catch {
    return Response.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(json)
  if (!parsed.success) {
    return Response.json({ error: 'Describe your scene in a few words.' }, { status: 400 })
  }

  const result = await createVideo({
    userId: session.user.id,
    prompt: parsed.data.prompt,
  })

  if (result.reason === 'quota_exhausted') {
    return Response.json(
      { error: 'Your 2 free videos are used up. Choose a pass to keep rendering.', reason: 'quota_exhausted' },
      { status: 402 },
    )
  }
  if (result.reason === 'rate_limited') {
    return Response.json(
      { error: 'Too many renders at once. Wait a moment and try again.', reason: 'rate_limited' },
      { status: 429 },
    )
  }
  if (!result.video) {
    return Response.json({ error: 'Could not start your render. Please try again.' }, { status: 500 })
  }

  try {
    await generateAiVideo({
      videoId: result.video.id,
      userId: session.user.id,
      prompt: parsed.data.prompt,
    })
  } catch (error) {
    const message =
      error instanceof VideoApiError
        ? error.message
        : 'The AI render did not finish. Your free video was not used — please try again.'
    return Response.json(
      { error: message },
      { status: error instanceof VideoApiError && error.code === 'NOT_CONFIGURED' ? 503 : 502 },
    )
  }

  const [entitlement, videos] = await Promise.all([
    getRenderEntitlement(session.user.id),
    listVideosForUser(session.user.id, 5),
  ])

  const fresh = videos.find((video) => video.id === result.video!.id) ?? null

  return Response.json(
    {
      video: fresh ? serializeVideo(fresh) : null,
      entitlement,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
