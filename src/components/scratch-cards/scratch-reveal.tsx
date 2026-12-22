"use client"

import * as React from "react"

/**
 * A scratch-off panel. The code sits underneath a silver layer that the customer rubs away with a finger or mouse. Once about
 * half of the layer is gone, the rest clears by itself. This is a reveal, not a lock: the card only works at the counter when
 * the customer being billed has the same phone number.
 */
export function ScratchReveal({ code, won, accent = "#1212C8", prizeFont, codeFont }: { code: string; won: string; accent?: string; prizeFont?: string; codeFont?: string }) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const drawing = React.useRef(false);
  const last = React.useRef<{ x: number; y: number } | null>(null);
  const [revealed, setRevealed] = React.useState(false);

  const paintLayer = React.useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ratio = window.devicePixelRatio || 1;
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#C9CED9");
    gradient.addColorStop(0.5, "#E9ECF2");
    gradient.addColorStop(1, "#AEB5C4");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "rgba(40,46,64,0.65)";
    ctx.font = "600 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Scratch here", width / 2, height / 2);
    ctx.globalCompositeOperation = "destination-out";
  }, []);

  React.useEffect(() => {
    paintLayer();
    const onResize = () => paintLayer();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [paintLayer]);

  // Estimate how much of the layer is gone by sampling its alpha channel.
  const checkProgress = React.useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let cleared = 0;
    let total = 0;
    for (let i = 3; i < data.length; i += 16) {
      total++;
      if (data[i] < 128) cleared++;
    }
    if (total > 0 && cleared / total > 0.5) {
      setRevealed(true);
      canvas.style.transition = "opacity 400ms";
      canvas.style.opacity = "0";
    }
  }, []);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function scratchTo(x: number, y: number) {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const from = last.current ?? { x, y };
    ctx.lineWidth = 36;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    last.current = { x, y };
  }

  return (
    <div className="space-y-3">
      <div ref={wrapRef} className="relative h-44 w-full overflow-hidden rounded-2xl border border-[#DCE3F5] bg-white">
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7390]">You won</p>
          <p className="text-2xl font-extrabold" style={{ color: accent, fontFamily: prizeFont }}>{won}</p>
          <p className="mt-1 font-mono text-xl font-bold tracking-[0.2em]" style={{ color: accent, fontFamily: codeFont ?? "monospace" }}>{code}</p>
        </div>
        <canvas
          ref={canvasRef}
          aria-label="Scratch to reveal your code"
          role="img"
          className={`absolute inset-0 h-full w-full touch-none ${revealed ? "pointer-events-none" : "cursor-crosshair"}`}
          onPointerDown={(event) => {
            if (revealed) return;
            drawing.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            const { x, y } = point(event);
            last.current = null;
            scratchTo(x, y);
          }}
          onPointerMove={(event) => {
            if (!drawing.current || revealed) return;
            const { x, y } = point(event);
            scratchTo(x, y);
          }}
          onPointerUp={() => {
            drawing.current = false;
            last.current = null;
            checkProgress();
          }}
          onPointerLeave={() => {
            drawing.current = false;
            last.current = null;
          }}
        />
      </div>
      <p className="text-center text-xs text-[#6B7390]">{revealed ? "Show this code at the counter when you pay." : "Rub the silver layer to reveal your code."}</p>
    </div>
  );
}
