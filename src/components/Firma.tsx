import { useEffect, useRef } from 'react'
import type { PointerEvent as EventoPuntero } from 'react'

// Lienzo para firmar con el dedo o el Apple Pencil.
// Avisa con la imagen PNG de la firma (o null si se borra).
export default function Firma({ onCambio }: { onCambio: (png: string | null) => void }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const dibujando = useRef(false)
  const ultimo = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const c = lienzo.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = window.devicePixelRatio || 1
    c.width = c.clientWidth * dpr
    c.height = c.clientHeight * dpr
    ctx.scale(dpr, dpr)
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#000000'
  }, [])

  const posicion = (e: EventoPuntero<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  function empezar(e: EventoPuntero<HTMLCanvasElement>) {
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dibujando.current = true
    const p = posicion(e)
    ultimo.current = p
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.01, p.y + 0.01)
    ctx.stroke()
  }

  function mover(e: EventoPuntero<HTMLCanvasElement>) {
    if (!dibujando.current) return
    const ctx = e.currentTarget.getContext('2d')
    if (!ctx) return
    const p = posicion(e)
    ctx.beginPath()
    ctx.moveTo(ultimo.current.x, ultimo.current.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    ultimo.current = p
  }

  function terminar(e: EventoPuntero<HTMLCanvasElement>) {
    if (!dibujando.current) return
    dibujando.current = false
    onCambio(e.currentTarget.toDataURL('image/png'))
  }

  function borrar() {
    const c = lienzo.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.restore()
    onCambio(null)
  }

  return (
    <div>
      <canvas
        ref={lienzo}
        className="h-44 w-full touch-none rounded-2xl border border-borde bg-white"
        onPointerDown={empezar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
      />
      <button type="button" onClick={borrar} className="mt-2 text-sm font-semibold underline">
        Borrar firma
      </button>
    </div>
  )
}
