'use client'

import { useEffect, useRef, useState } from 'react'
import { Clapperboard, CircleAlert, Download, Film, Loader2, Sparkles, Wand2 } from 'lucide-react'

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
  style: string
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

const STYLES: { id: string; label: string }[] = [
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'realistic', label: 'Realistic' },
  { id: 'anime', label: 'Anime' },
  { id: 'retro', label: 'Retro VHS' },
  { id: 'dreamy', label: 'Dreamy' },
]

const DURATIONS = [
  { seconds: 2, label: '2s', hint: 'Fastest' },
  { seconds: 3, label: '3s', hint: 'Quick' },
  { seconds: 4, label: '4s', hint: 'Balanced' },
  { seconds: 6, label: '6s', hint: 'Longest' },
]

const STYLE_EMOJI: Record<string, string> = {
  cinematic: '🎬',
  realistic: '📷',
  anime: '🌸',
  retro: '📺',
  dreamy: '☁️',
}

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
  const [style, setStyle] = useState('cinematic')
  const [durationSeconds, setDurationSeconds] = useState(2)
  const [rendering, setRendering] = useState(false)
  const [renderStage, setRenderStage] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!rendering) return
    const started = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [rendering])

  async function renderWithRetry(scene: string, duration: number, chosenStyle: string) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch('/api/videos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: scene, durationSeconds: duration, style: chosenStyle }),
          signal: AbortSignal.timeout(540_000),
        })
        const data = (await response.json().catch(() => null)) as StudioResponse | null
        if (response.ok) return data
        const message = data?.error ?? ''
        if (response.status === 503 || message.includes('busy') || message.includes('loading')) {
          setRenderStage('The AI model is warming up — still trying…')
          continue
        }
        throw new Error(message || 'The render did not finish. Please try again.')
      } catch (fetchError) {
        if (
          fetchError instanceof Error &&
          fetchError.message !== 'The render did not finish. Please try again.' &&
          attempt < 2
        ) {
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
    setElapsed(0)
    setRenderStage('Sending your scene to the AI…')

    try {
      const data = await renderWithRetry(scene, durationSeconds, style)

      if (!data?.video || data.video.status !== 'ready' || !data.video.fileData) {
        setError(data?.error || 'The render did not finish. Please try again.')
        return
      }

      if (data.entitlement) setEntitlement(data.entitlement)
      if (data.video) {
        setVideos((current) => [
          data.video as VideoItem,
          ...current.filter((item) => item.id !== data.video!.id),
        ])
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
  const activeStyle = STYLES.find((item) => item.id === style)

  return (
    <section className="studio-card studio-card--hero" aria-labelledby="studio-title">
      <div className="studio-hero-glow" aria-hidden="true" />
      <div className="history-head studio-head">
        <div>
          <h2 className="history-title studio-title" id="studio-title">
            <Sparkles size={18} aria-hidden="true" /> Video studio
          </h2>
          <p className="studio-sub">
            {entitlement.hasActivePass
              ? 'Unlimited renders with your active pass.'
              : freeLeft && freeLeft > 0
                ? `${freeLeft} of 2 free ${freeLeft === 1 ? 'video' : 'videos'} left. No payment needed yet.`
                : 'Free videos used up — pick a pass to keep rendering.'}
          </p>
        </div>
        <span className="studio-badge">
          <Wand2 size={13} aria-hidden="true" /> AI powered
        </span>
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

            <div className="option-row">
              <span className="composer-label">Type of video</span>
              <div className="option-chips" role="radiogroup" aria-label="Type of video">
                {STYLES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={style === item.id}
                    className={`option-chip${style === item.id ? ' option-chip--active' : ''}`}
                    onClick={() => setStyle(item.id)}
                    disabled={rendering}
                  >
                    <span aria-hidden="true">{STYLE_EMOJI[item.id]}</span> {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="option-row">
              <span className="composer-label">Duration</span>
              <div className="option-chips" role="radiogroup" aria-label="Video duration">
                {DURATIONS.map((item) => (
                  <button
                    key={item.seconds}
                    type="button"
                    role="radio"
                    aria-checked={durationSeconds === item.seconds}
                    className={`option-chip${durationSeconds === item.seconds ? ' option-chip--active' : ''}`}
                    onClick={() => setDurationSeconds(item.seconds)}
                    disabled={rendering}
                  >
                    {item.label}
                    <span className="option-hint">{item.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {error ? (
              <p className="form-error" role="alert">
                <CircleAlert size={15} aria-hidden="true" /> {error}
              </p>
            ) : null}

            <button
              type="button"
              className="btn btn-primary btn-block studio-render-btn"
              onClick={() => void handleRender()}
              disabled={rendering}
              aria-busy={rendering}
            >
              {rendering ? (
                <>
                  <Loader2 size={16} className="spin" aria-hidden="true" />
                  <span className="studio-progress-copy">
                    {renderStage || 'Rendering…'}
                    <span className="studio-timer">{elapsed}s elapsed</span>
                  </span>
                </>
              ) : (
                <>
                  <Clapperboard size={16} aria-hidden="true" />
                  Render {durationSeconds}s {activeStyle?.label.toLowerCase() ?? ''} video with AI
                </>
              )}
            </button>
            <p className="studio-hint">
              Tip: 2–3 second clips render fastest. Longer scenes and detailed prompts take more
              time.
            </p>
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
                    {video.durationSeconds}s
                    {' · '}
                    {STYLES.find((item) => item.id === video.style)?.label ?? video.style}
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
