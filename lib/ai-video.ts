import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { videos } from '@/lib/db/schema'
import { logPaymentEvent } from '@/lib/payments'

const HF_MODEL = 'Wan-AI/Wan2.2-T2V-A14B'
const HF_BASE_URL = 'https://router.huggingface.co'
const REQUEST_TIMEOUT_MS = 480_000
const MAX_FILE_BYTES = 24_000_000

export class VideoApiError extends Error {
  code: string

  constructor(message: string, code = 'VIDEO_API_ERROR') {
    super(message)
    this.name = 'VideoApiError'
    this.code = code
  }
}

function getToken() {
  const token = process.env.HF_TOKEN?.trim()
  if (!token) {
    throw new VideoApiError(
      'Video rendering is not configured yet. Please try again later.',
      'NOT_CONFIGURED',
    )
  }
  return token
}

function dataUri(bytes: Uint8Array, mediaType: string) {
  return `data:${mediaType};base64,${Buffer.from(bytes).toString('base64')}`
}

// Generates a real AI video from the prompt with Hugging Face's text-to-video
// model. The finished file is returned as a data URI so it can be stored
// directly in the app's own database (no external file storage needed).
export async function generateAiVideo(input: {
  videoId: string
  userId: string
  prompt: string
}) {
  let result: { dataUri: string }
  try {
    const token = getToken()
    const response = await fetch(`${HF_BASE_URL}/v1/models/${HF_MODEL}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputs: input.prompt,
        parameters: {},
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (response.status === 401 || response.status === 403) {
      throw new VideoApiError('The video service rejected access. Check the API key.', 'AUTH_FAILED')
    }
    if (response.status === 429) {
      throw new VideoApiError(
        'The video service is busy. Please try again in a minute.',
        'RATE_LIMITED',
      )
    }
    if (response.status === 503) {
      throw new VideoApiError(
        'The video model is loading. Please try again in a minute.',
        'MODEL_LOADING',
      )
    }

    const contentType = response.headers.get('content-type') ?? ''

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300)
      console.error('HF video request failed:', response.status, detail)
      throw new VideoApiError('The AI video service could not render this scene.', 'REQUEST_FAILED')
    }

    if (contentType.includes('application/json')) {
      // JSON responses carry the video as base64 under common field names.
      const payload = (await response.json().catch(() => null)) as
        | { video?: string; output?: string | { url?: string }; url?: string }
        | null
      const base64 =
        (typeof payload?.video === 'string' && payload.video) ||
        (typeof payload?.output === 'string' && payload.output) ||
        (typeof payload?.url === 'string' && payload.url) ||
        ''
      if (base64.startsWith('data:')) {
        result = { dataUri: base64 }
      } else if (base64) {
        result = { dataUri: `data:video/mp4;base64,${base64}` }
      } else if (payload && typeof payload === 'object' && 'url' in payload && payload.url && typeof payload.url === 'string' && payload.url.startsWith('http')) {
        const file = await fetch(payload.url, {
          signal: AbortSignal.timeout(120_000),
        })
        if (!file.ok) throw new VideoApiError('Could not fetch the finished video.', 'REQUEST_FAILED')
        const bytes = new Uint8Array(await file.arrayBuffer())
        if (bytes.byteLength > MAX_FILE_BYTES) {
          throw new VideoApiError('The finished video is too large to save.', 'TOO_LARGE')
        }
        const type = file.headers.get('content-type') ?? 'video/mp4'
        result = { dataUri: dataUri(bytes, type) }
      } else {
        throw new VideoApiError('The video service returned an unexpected response.', 'REQUEST_FAILED')
      }
    } else {
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.byteLength > MAX_FILE_BYTES) {
        throw new VideoApiError('The finished video is too large to save.', 'TOO_LARGE')
      }
      const type = contentType.startsWith('video/') ? contentType : 'video/mp4'
      result = { dataUri: dataUri(bytes, type) }
    }
  } catch (error) {
    if (error instanceof VideoApiError) {
      await db
        .update(videos)
        .set({ status: 'failed' })
        .where(eq(videos.id, input.videoId))
      await logPaymentEvent(input.userId, 'video_failed', 'studio', {
        videoId: input.videoId,
        code: error.code,
      })
      // Refund the free credit on failure so the user is not charged a slot.
      await refundVideoSlot(input.userId, input.videoId)
      throw error
    }
    throw error
  }

  await db
    .update(videos)
    .set({ status: 'ready', fileData: result.dataUri })
    .where(eq(videos.id, input.videoId))

  return result
}

// On failure the render row is marked failed and freed from the quota, since
// free credits are counted as rows that are not 'failed'.
async function refundVideoSlot(userId: string, videoId: string) {
  await db.delete(videos).where(eq(videos.id, videoId))
}
