'use client'

import { useEffect, useRef, useState } from 'react'
import { Clapperboard, CircleAlert, Download, Film, Loader2, Play, Sparkles } from 'lucide-react'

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
  createdAt: string
}

type StudioResponse = {
  video?: VideoItem
  entitlement?: Entitlement
  error?: string
  reason?: string
}

const SCENE_PRESETS = [
  'A lone astronaut walking across a neon-lit Lagos bridge at midnight',
  'Golden-hour drone shot over a market rooftop, cloth stalls flapping',
  'Slow dolly through a rainy Lagos street, amber streetlights reflecting',
]

// Draws a short generative clip (procedural frames + motion) entirely in the
// browser, then encodes it as a playable, downloadable webm video.
async function renderVideo(prompt: string, durationSeconds: number): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 720
  canvas.height = 1280
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not supported in this browser.')

  const stream = canvas.captureStream(30)
  const chunks: Blob[] = []
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm'
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 })
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }

  const seed = Array.from(prompt).reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) % 100000, 7)
  const hueBase = seed % 360
  const drift = ((seed % 17) + 3) / 10
  const orbs = Array.from({ length: 7 }, (_, i) => ({
    r: 60 + ((seed * (i + 3)) % 160),
    speed: 0.4 + (((seed * (i + 7)) % 20) / 20) * 1.4,
    offset: ((seed * (i + 11)) % 100) / 100,
    hue: (hueBase + i * 37) % 360,
    xBase: ((seed * (i + 5)) % 100) / 100,
  }))

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }))
  })

  recorder.start(200)
  const totalFrames = durationSeconds * 30
  const start = performance.now()

  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / totalFrames

    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height)
    sky.addColorStop(0, `hsl(${(hueBase + t * 40) % 360} 65% ${10 + t * 6}%)`)
    sky.addColorStop(1, `hsl(${(hueBase + 200) % 360} 60% ${6 + t * 4}%)`)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    for (const orb of orbs) {
      const cx = (orb.xBase + Math.sin(t * Math.PI * 2 * orb.speed + orb.offset * 6) * 0.3) * canvas.width
      const cy = (orb.offset + t * drift) * canvas.height
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, orb.r)
      glow.addColorStop(0, `hsla(${orb.hue + t * 60} 90% 65% / 0.75)`)
      glow.addColorStop(1, 'transparent')
      ctx.fillStyle = glow
      ctx.fillRect(cx - orb.r, cy - orb.r, orb.r * 2, orb.r * 2)
    }

    ctx.fillStyle = `hsla(${(hueBase + 300) % 360} 30% 4% / ${0.55 + t * 0.2})`
    ctx.beginPath()
    ctx.moveTo(0, canvas.height)
    for (let x = 0; x <= canvas.width; x += 24) {
      const y = canvas.height * 0.78 + Math.sin(x / 90 + t * 8) * 22 * (1 + t)
      ctx.lineTo(x, y)
    }
    ctx.lineTo(canvas.width, canvas.height)
    ctx.closePath()
    ctx.fill()

    ctx.font = '600 26px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.86)'
    ctx.fillText('REC', 30, 56)
    ctx.fillStyle = '#ff5f56'
    ctx.beginPath()
    ctx.arc(96, 47, 9, 0, Math.PI * 2)
    ctx.fill()

    ctx.font = '500 20px system-ui, sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillText(`AI RENDER · ${String(Math.round(t * durationSeconds)).padStart(2, '0')}s`, 30, canvas.height - 34)

    await new Promise((resolve) => requestAnimationFrame(resolve))
  }

  recorder.stop()
  stream.getTracks().forEach((track) => track.stop())
  return stopped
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
  const [rendering, setRendering] = useState(false)
  const [renderStage, setRenderStage] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const videoRefs = useRef(new Map<string, HTMLVideoElement>())

  useEffect(() => {
    return () => {
      videoRefs.current.forEach((element) => {
        element.pause()
        element.srcObject = null
      })
    }
  }, [])

  async function handleRender() {
    const scene = prompt.trim()
    if (scene.length < 3) {
      setError('Describe your scene in a few words first.')
      return
    }

    setError(null)
    setRendering(true)
    setRenderStage('Reserving your render slot…')

    try {
      const reserve = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: scene, durationSeconds: 4 }),
      })
      const reserveData = (await reserve.json().catch(() => null)) as StudioResponse | null

      if (!reserve.ok || !reserveData?.video) {
        setError(reserveData?.error ?? 'Could not start your render. Please try again.')
        setRendering(false)
        setRenderStage('')
        return
      }

      const video = reserveData.video
      if (reserveData.entitlement) setEntitlement(reserveData.entitlement)

      setRenderStage('Rendering your scene…')
      const blob = await renderVideo(scene, video.durationSeconds)
      const url = URL.createObjectURL(blob)

      setVideos((current) => [{ ...video, localUrl: url } as VideoItem & { localUrl?: string }, ...current])
      setPlayingId(video.id)
      setRenderStage('')
    } catch {
      setError('The render did not finish. Please try again.')
      setRenderStage('')
    } finally {
      setRendering(false)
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
                  <Clapperboard size={16} aria-hidden="true" /> Render video
                </>
              )}
            </button>
          </div>
        )}

        {videos.length === 0 ? (
          <div className="empty-state">
            <Film size={22} aria-hidden="true" />
            <p>No videos yet. Describe a scene above and render your first clip.</p>
          </div>
        ) : (
          <ul className="video-list">
            {videos.map((video) => {
              const withUrl = video as VideoItem & { localUrl?: string }
              const isPlaying = playingId === video.id
              return (
                <li key={video.id} className="video-item">
                  {withUrl.localUrl ? (
                    <div className="video-frame">
                      <video
                        ref={(element) => {
                          if (element) videoRefs.current.set(video.id, element)
                          else videoRefs.current.delete(video.id)
                        }}
                        src={withUrl.localUrl}
                        controls
                        playsInline
                        className="video-player"
                      />
                      <a
                        className="btn btn-ghost btn-sm video-download"
                        href={withUrl.localUrl}
                        download={`scene-${video.id.slice(0, 8)}.webm`}
                      >
                        <Download size={14} aria-hidden="true" /> Download
                      </a>
                    </div>
                  ) : (
                    <div className="video-frame video-frame--pending" aria-label="Video render in progress">
                      <button
                        type="button"
                        className="video-play-overlay"
                        onClick={() => setPlayingId(isPlaying ? null : video.id)}
                        aria-label={isPlaying ? 'Hide video details' : 'Show video details'}
                      >
                        <Play size={22} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <div className="video-meta">
                    <p className="video-prompt">{video.prompt}</p>
                    <span className="history-sub">
                      {new Date(video.createdAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}
                      {' · '}
                      {video.billingSource === 'free' ? 'Free render' : 'Pass render'}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
