'use client'

import { useEffect, useRef, useState } from 'react'
import { Clapperboard, CircleAlert, Download, Film, Loader2, Sparkles } from 'lucide-react'

export type Entitlement = {
  canRender: boolean
  freeRemaining: number
  hasActivePass: boolean
}

export type VideoItem = {
  id: string
  prompt: string
  billingSource: string
  durationSeconds: number
  status: string
  fileData: string | null
  createdAt: string
}

type StudioResponse = {
  video?: VideoItem | null
  entitlement?: Entitlement
  videos?: VideoItem[]
  error?: string
  reason?: string
}

const SCENE_PRESETS = [
  'A lone astronaut walking across a neon-lit Lagos bridge at midnight',
  'Golden-hour drone shot over a market rooftop, cloth stalls flapping',
  'Slow dolly through a rainy Lagos street, amber streetlights reflecting',
]

export function VideoStudio({
  initialEntitlement,
  initialVideos,
}: {
  initialEntitlement: Entitlement
  initialVideos: VideoItem[]
}) {
  const [entitlement, setEntitlement] = useState(initialEntitlement)
  const [videos, setVideos] = useState(initialVideos)
  const [prompt, setPrompt] = useState('')
  const [rendering, setRendering] = useState(false)
  const [renderStage, setRenderStage] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Long AI renders can outlive one fetch attempt; keep trying until done.
  async function renderWithRetry(scene: string): Promise<StudioResponse | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch('/api/videos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: scene }),
          signal: AbortSignal.timeout(540_000),
        })
        const data = (await response.json().catch(() => null)) as StudioResponse | null
        if (response.ok) return data
        // Model loading and busy states are worth a retry; config/quota errors are not.
        if (response.status === 503 || (data?.error ?? '').includes('busy') || (data?.error ?? '').includes('loading')) {
          setRenderStage(attempt < 2 ? 'The AI model is warming up — still trying…' : renderStage)
          continue
        }
        throw new Error(data?.error || 'The render did not finish. Please try again.')
      } catch (fetchError) {
        if (fetchError instanceof Error && fetchError.message !== 'The render did not finish. Please try again.') {
          if (attempt === 2) throw fetchError
          continue
        }
        throw fetchError
      }
    }
    return null
  }

  async function handleRender() {
    const scene = prompt.trim()
    if (scene.length < 3) {
      setError('Describe your scene in a few words first.')
      return
    }

    setError(null)
    setRendering(true)
    setRenderStage('Sending your scene to the AI…')

    try {
      const data = await renderWithRetry(scene)

      if (!data?.video || data.video.status !== 'ready' || !data.video.fileData) {
        setError(data?.error || 'The render did not finish. Please try again.')
        return
      }

      if (data.entitlement) setEntitlement(data.entitlement)
      if (data.video) {
        setVideos((current) => [data.video as VideoItem, ...current.filter((v) => v.id !== data.video!.id)])
      }
      setPrompt('')
    } catch (renderError) {
      setError(
        renderError instanceof Error
          ? renderError.message
          : 'The render did not finish. Please try again.',
      )
    } finally {
      setRendering(false)
      setRenderStage('')
    }
  }

  const freeLeft = entitlement.hasActivePass ? null : entitlement.freeRemaining
  const blocked = !entitlement.canRender

  return (
    <section className="studio-card" aria-labelledby="studio-title">
      <div className="history-head">
        <div>
          <h2 className="history-title" id="studio-title">
            <Sparkles size={17} aria-hidden="true" /> Video studio
          </h2>
          <p className="studio-sub">
            {entitlement.hasActivePass
              ? 'Unlimited renders with your active pass.'
              : freeLeft && freeLeft > 0
                ? `${freeLeft} of 2 free ${freeLeft === 1 ? 'video' : 'videos'} left. No payment needed yet.`
                : 'Free videos used up — pick a pass to keep rendering.'}
          </p>
        </div>
      </div>

      <div className="studio-body">
        {blocked ? (
          <div className="paywall" role="status">
            <Film size={20} aria-hidden="true" />
            <div>
              <p className="paywall-title">You have used your 2 free videos</p>
              <p className="paywall-text">
                Choose a pass to unlock unlimited renders. Your free videos stay saved below.
              </p>
            </div>
            <a href="/plans" className="btn btn-primary">
              Choose a pass
            </a>
          </div>
        ) : (
          <div className="composer">
            <label className="composer-label" htmlFor="scene-prompt">
              Describe your scene
            </label>
            <textarea
              id="scene-prompt"
              className="composer-input"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="e.g. A dancer in an amber dress turning through a sunlit Lagos market at golden hour"
              rows={3}
              maxLength={600}
              disabled={rendering}
            />
            <div className="composer-presets">
              {SCENE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="preset-chip"
                  onClick={() => setPrompt(preset)}
                  disabled={rendering}
                >
                  {preset.length > 44 ? `${preset.slice(0, 44)}…` : preset}
                </button>
              ))}
            </div>
            {error ? (
              <p className="form-error" role="alert">
                <CircleAlert size={15} aria-hidden="true" /> {error}
              </p>
            ) : null}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleRender()}
              disabled={rendering}
              aria-busy={rendering}
            >
              {rendering ? (
                <>
                  <Loader2 size={16} className="spin" aria-hidden="true" /> {renderStage || 'Rendering…'}
                </>
              ) : (
                <>
                  <Clapperboard size={16} aria-hidden="true" /> Render video with AI
                </>
              )}
            </button>
          </div>
        )}

        {videos.length === 0 ? (
          <div className="empty-state">
            <Film size={22} aria-hidden="true" />
            <p>No videos yet. Describe a scene above and render your first AI clip.</p>
          </div>
        ) : (
          <ul className="video-list">
            {videos.map((video) => (
              <li key={video.id} className="video-item">
                {video.status === 'ready' && video.fileData ? (
                  <div className="video-frame">
                    <video
                      src={video.fileData}
                      controls
                      playsInline
                      className="video-player"
                      preload="metadata"
                    />
                    <a
                      className="btn btn-ghost btn-sm video-download"
                      href={video.fileData}
                      download={`scene-${video.id.slice(0, 8)}.mp4`}
                    >
                      <Download size={14} aria-hidden="true" /> Download
                    </a>
                  </div>
                ) : (
                  <div className="video-frame video-frame--pending" aria-label="Video render failed">
                    <Film size={20} aria-hidden="true" />
                  </div>
                )}
                <div className="video-meta">
                  <p className="video-prompt">{video.prompt}</p>
                  <span className="history-sub">
                    {new Date(video.createdAt).toLocaleString('en-NG', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                    {' · '}
                    {video.billingSource === 'free' ? 'Free render' : 'Pass render'}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
