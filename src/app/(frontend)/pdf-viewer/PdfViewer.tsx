'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, ExternalLink, Minus, Plus } from 'lucide-react'

const bn = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[+d])

// Mobile-friendly PDF.js viewer (2026-12-24): Android Chrome's native
// iframe/object PDF viewer is unreliable, so pages render to canvas
// here — touch scroll, pinch/button zoom, page indicator. PDF.js is
// dynamically imported ONLY on this route, so the home page bundle
// stays fast. The PDF itself streams straight from Cloudflare R2 via
// a short-lived presigned URL with range requests (first pages show
// before the whole file downloads); nothing proxies through Vercel.
export default function PdfViewer({ title, viewUrl, downloadUrl }: {
  title: string; viewUrl: string; downloadUrl: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const pagesRef = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const renderRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    let cancelled = false
    let observer: IntersectionObserver | undefined
    let pageObserver: IntersectionObserver | undefined
    ;(async () => {
      try {
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url,
        ).toString()
        const doc = await pdfjs.getDocument({ url: viewUrl }).promise
        if (cancelled) return
        setTotal(doc.numPages)
        const host = pagesRef.current
        if (!host) return
        host.replaceChildren()
        const rendered = new Map<number, number>() // page -> zoom rendered at
        const renderPage = async (num: number) => {
          const atZoom = zoomRef.current
          if (rendered.get(num) === atZoom) return
          rendered.set(num, atZoom)
          const pdfPage = await doc.getPage(num)
          const base = pdfPage.getViewport({ scale: 1 })
          const width = Math.min(host.clientWidth, 900)
          const scale = (width / base.width) * atZoom *
            Math.min(window.devicePixelRatio || 1, 2)
          const viewport = pdfPage.getViewport({ scale })
          const wrap = host.children[num - 1] as HTMLElement | undefined
          if (!wrap || cancelled) return
          let canvas = wrap.querySelector('canvas')
          if (!canvas) {
            canvas = document.createElement('canvas')
            canvas.className = 'block h-auto w-full bg-white shadow'
            wrap.replaceChildren(canvas)
          }
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)
          const context = canvas.getContext('2d')
          if (!context) return
          await pdfPage.render({ canvas, canvasContext: context, viewport }).promise
            .catch(() => { rendered.delete(num) })
        }
        // Placeholders first (correct aspect), render lazily near viewport.
        for (let num = 1; num <= doc.numPages; num++) {
          const pdfPage = await doc.getPage(num)
          const base = pdfPage.getViewport({ scale: 1 })
          const wrap = document.createElement('div')
          wrap.dataset.page = String(num)
          wrap.className = 'mx-auto w-full max-w-[900px]'
          wrap.style.aspectRatio = `${base.width} / ${base.height}`
          wrap.innerHTML =
            '<div class="grid h-full place-items-center bg-white/60 text-sm text-muted">পৃষ্ঠা লোড হচ্ছে…</div>'
          host.appendChild(wrap)
        }
        if (cancelled) return
        setLoading(false)
        observer = new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.isIntersecting)
              void renderPage(Number((entry.target as HTMLElement).dataset.page))
        }, { rootMargin: '1200px 0px' })
        pageObserver = new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.isIntersecting)
              setPage(Number((entry.target as HTMLElement).dataset.page))
        }, { rootMargin: '-40% 0px -55% 0px' })
        for (const child of Array.from(host.children)) {
          observer.observe(child)
          pageObserver.observe(child)
        }
        renderRef.current = () => {
          for (const child of Array.from(host.children)) {
            const rect = child.getBoundingClientRect()
            if (rect.bottom > -1200 && rect.top < window.innerHeight + 1200)
              void renderPage(Number((child as HTMLElement).dataset.page))
          }
        }
      } catch {
        if (!cancelled) {
          setLoading(false)
          setError('PDFটি এখানে খোলা যাচ্ছে না। ডাউনলোড করে পড়ো, অথবা নতুন ট্যাবে খোলো।')
        }
      }
    })()
    return () => { cancelled = true; observer?.disconnect(); pageObserver?.disconnect() }
  }, [viewUrl])

  // Re-render visible pages sharper after zoom settles.
  useEffect(() => {
    const timer = setTimeout(() => renderRef.current?.(), 250)
    return () => clearTimeout(timer)
  }, [zoom])

  // Pinch zoom (two-finger) on the page column.
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const clampZoom = (value: number) => Math.min(3, Math.max(1, value))


  // One-click download: fetch the PDF from R2 (CORS allows it) and
  // save it via a blob URL, so a single tap downloads the file
  // instead of opening it in the browser's own PDF viewer first.
  async function download() {
    if (downloading) return
    setDownloading(true)
    try {
      const response = await fetch(downloadUrl)
      if (!response.ok) throw new Error('download failed')
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${title.replace(/[^\w\u0980-\u09FF. -]+/g, '_')}.pdf`
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch {
      window.location.href = downloadUrl
    } finally {
      setDownloading(false)
    }
  }
  return (
    <div className="mx-auto max-w-5xl px-3 pb-16 sm:px-5">
      <header className="sticky top-0 z-10 -mx-3 flex items-center gap-2 border-b border-line bg-paper/95 px-3 py-3 backdrop-blur sm:-mx-5 sm:px-5">
        <h1 className="min-w-0 flex-1 truncate font-bold text-brand">{title}</h1>
        {total > 0 && (
          <span className="shrink-0 rounded-full bg-brand/10 px-3 py-1 text-sm font-semibold text-brand">
            পৃষ্ঠা {bn(page)} / {bn(total)}
          </span>
        )}
        <button type="button" aria-label="ছোট করো" disabled={zoom <= 1}
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface disabled:opacity-40"
          onClick={() => setZoom((z) => clampZoom(z - 0.25))}>
          <Minus size={18} />
        </button>
        <button type="button" aria-label="বড় করো" disabled={zoom >= 3}
          className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface disabled:opacity-40"
          onClick={() => setZoom((z) => clampZoom(z + 0.25))}>
          <Plus size={18} />
        </button>
        <button type="button" onClick={() => void download()} disabled={downloading}
          className="primary shrink-0 px-4! py-2.5! disabled:opacity-60">
          <Download size={17} /> {downloading ? 'নামছে…' : 'ডাউনলোড'}
        </button>
      </header>
      {loading && <p role="status" className="py-16 text-center text-muted">PDF লোড হচ্ছে…</p>}
      {error && (
        <div role="alert" className="panel mx-auto my-10 max-w-md p-6 text-center">
          <p className="mb-5">{error}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => void download()} disabled={downloading}
              className="primary disabled:opacity-60">
              <Download size={17} /> {downloading ? 'নামছে…' : 'ডাউনলোড'}
            </button>
            <a href={viewUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 rounded-xl border border-brand/30 px-4 py-2.5 font-semibold text-brand">
              নতুন ট্যাবে খোলো <ExternalLink size={16} />
            </a>
          </div>
        </div>
      )}
      <div ref={containerRef} className="overflow-x-auto pt-4"
        style={{ touchAction: 'pan-x pan-y' }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const [a, b] = [e.touches[0], e.touches[1]]
            pinch.current = {
              distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
              zoom: zoomRef.current,
            }
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinch.current) {
            const [a, b] = [e.touches[0], e.touches[1]]
            const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
            setZoom(clampZoom(pinch.current.zoom * distance / pinch.current.distance))
          }
        }}
        onTouchEnd={() => { pinch.current = null }}>
        <div ref={pagesRef} className="grid gap-4"
          style={{ width: `${zoom * 100}%`, maxWidth: zoom > 1 ? 'none' : undefined }} />
      </div>
      <p className="pt-6 text-center text-sm text-muted">
        পড়া শেষে আগের পৃষ্ঠায় ফিরে Progress আপডেট করো।
      </p>
    </div>
  )
}
