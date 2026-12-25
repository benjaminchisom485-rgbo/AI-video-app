import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { videos } from '@/lib/db/schema'
import { logPaymentEvent } from '@/lib/payments'

// Text-to-video model served through Hugging Face's inference endpoint.
// Override with HF_VIDEO_MODEL if a different model is wanted.
const HF_MODEL = process.env.HF_VIDEO_MODEL?.trim() || 'damo-vilab/text-to-video-ms-1.7b'

// Current router URL first, legacy inference host as a fallback.
const ENDPOINTS = [
  `https://router.huggingface.co/hf-inference/models/${HF_MODEL}`,
  `https://api-inference.huggingface.co/models/${HF_MODEL}`,
]

const REQUEST_TIMEOUT_MS = 300_000
const MAX_FILE_BYTES = 24_000_000
const LOADING_RETRY_DELAYS_MS = [20_000, 30_000]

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

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function extractDataUri(
  payload: { video?: string; output?: unknown; url?: string } | null,
): string | null {
  if (!payload) return null
  const base64 =
    (typeof payload.video === 'string' && payload.video) ||
    (typeof payload.output === 'string' && payload.output) ||
    ''
  if (base64.startsWith('data:')) return base64
  if (base64) return `data:video/mp4;base64,${base64}`
  if (typeof payload.url === 'string' && payload.url.startsWith('data:')) return payload.url
  return null
}

async function fetchRemoteVideo(url: string): Promise<string> {
  const file = await fetch(url, { signal: AbortSignal.timeout(120_000) })
  if (!file.ok) {
    throw new VideoApiError('Could not fetch the finished video.', 'REQUEST_FAILED')
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new VideoApiError('The finished video is too large to save.', 'TOO_LARGE')
  }
  const type = file.headers.get('content-type') ?? 'video/mp4'
  return dataUri(bytes, type.startsWith('video/') ? type : 'video/mp4')
}

async function requestRender(
  token: string,
  prompt: string,
  parameters: Record<string, number>,
): Promise<{ dataUri: string }> {
  let lastError: VideoApiError = new VideoApiError(
    'The AI video service could not render this scene.',
    'REQUEST_FAILED',
  )

  // Some models answer with JSON describing the video instead of raw bytes;
  // both shapes are handled, with retries while the model reports loading.
  for (let attempt = 0; attempt <= LOADING_RETRY_DELAYS_MS.length; attempt++) {
    for (const endpoint of ENDPOINTS) {
      let response: Response
      try {
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ inputs: prompt, parameters }),
          cache: 'no-store',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        })
      } catch {
        lastError = new VideoApiError(
          'Could not reach the AI video service. Please try again.',
          'UNREACHABLE',
        )
        continue
      }

      if (response.status === 401 || response.status === 403) {
        throw new VideoApiError(
          'The video service rejected access. Check the HF_TOKEN value.',
          'AUTH_FAILED',
        )
      }
      if (response.status === 429) {
        lastError = new VideoApiError(
          'The video service is busy. Please try again in a minute.',
          'RATE_LIMITED',
        )
        continue
      }
      if (response.status === 503) {
        // Model is warming up; retry after a wait.
        lastError = new VideoApiError('The model is still loading.', 'MODEL_LOADING')
        break
      }

      const contentType = response.headers.get('content-type') ?? ''

      if (!response.ok) {
        const detail = (await response.text().catch(() => '')).slice(0, 300)
        console.error('HF video request failed:', response.status, detail)
        lastError = new VideoApiError(
          'The AI video service could not render this scene.',
          'REQUEST_FAILED',
        )
        continue
      }

      if (contentType.includes('application/json')) {
        const payload = (await response.json().catch(() => null)) as {
          video?: string
          output?: unknown
          url?: string
        } | null
        const dataUri = extractDataUri(payload)
        if (dataUri) return { dataUri }
        if (payload && typeof payload.url === 'string' && payload.url.startsWith('http')) {
          return { dataUri: await fetchRemoteVideo(payload.url) }
        }
        // Loading responses also arrive as JSON with an "error" field.
        const message = typeof (payload as { error?: string })?.error === 'string' ? (payload as { error: string }).error : ''
        if (message.toLowerCase().includes('loading')) {
          lastError = new VideoApiError('The model is still loading.', 'MODEL_LOADING')
          break
        }
        lastError = new VideoApiError(
          'The video service returned an unexpected response.',
          'REQUEST_FAILED',
        )
        continue
      }

      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.byteLength === 0) {
        lastError = new VideoApiError(
          'The video service returned an empty video.',
          'REQUEST_FAILED',
        )
        continue
      }
      if (bytes.byteLength > MAX_FILE_BYTES) {
        throw new VideoApiError('The finished video is too large to save.', 'TOO_LARGE')
      }
      const type = contentType.startsWith('video/') ? contentType : 'video/mp4'
      return { dataUri: dataUri(bytes, type) }
    }

    if (attempt < LOADING_RETRY_DELAYS_MS.length) {
      await sleep(LOADING_RETRY_DELAYS_MS[attempt])
    }
  }

  throw lastError
}

// Generates a real AI video from the prompt. The finished file is returned as
// a data URI so it can be stored directly in the app's own database.
export async function generateAiVideo(input: {
  videoId: string
  userId: string
  prompt: string
  durationSeconds: number
  stylePrompt: string
}) {
  let result: { dataUri: string }
  try {
    const token = getToken()
    // Fewer frames keeps renders noticeably faster; the model generates
    // 8 fps clips, so 8 * duration frames covers the requested length.
    // Scenes longer than a few seconds repeat the segment, so the prompt
    // should describe the short scene, not the total runtime.
    const sceneSeconds = Math.min(input.durationSeconds, 4)
    const promptWithStyle = `${input.prompt}, ${input.stylePrompt}, ${sceneSeconds} second video`
    result = await requestRender(token, promptWithStyle, {
      num_frames: Math.min(sceneSeconds * 8, 32),
      num_inference_steps: 25,
    })
  } catch (error) {
    if (error instanceof VideoApiError) {
      await db.update(videos).set({ status: 'failed' }).where(eq(videos.id, input.videoId))
      await logPaymentEvent(input.userId, 'video_failed', 'studio', {
        videoId: input.videoId,
        code: error.code,
      })
      // Refund the render slot on failure so the user is not charged a video.
      await db.delete(videos).where(eq(videos.id, input.videoId))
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
