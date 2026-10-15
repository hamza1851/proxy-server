import React, { useEffect, useRef } from 'react';

const CHARS = '01ABCDEF<>/\\{}[]=+*ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ';
const FONT_SIZE = 14;
const FRAME_MS = 1000 / 24; // ~24fps is plenty for rain and spares mobile batteries

export const MatrixCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let last = 0;
    let drops: number[] = [];
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#04070a';
      ctx.fillRect(0, 0, width, height);
      const columns = Math.ceil(width / FONT_SIZE);
      // Preserve existing drops, extend/trim for the new width
      drops = Array.from({ length: columns }, (_, i) => drops[i] ?? Math.floor(Math.random() * -40));
    };

    const draw = (t: number) => {
      animId = requestAnimationFrame(draw);
      if (document.hidden || t - last < FRAME_MS) return;
      last = t;

      ctx.fillStyle = 'rgba(4, 7, 10, 0.1)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = `${FONT_SIZE}px "JetBrains Mono", monospace`;

      for (let i = 0; i < drops.length; i++) {
        const y = drops[i] * FONT_SIZE;
        if (y > 0) {
          const ch = CHARS[Math.floor(Math.random() * CHARS.length)];
          ctx.fillStyle = Math.random() > 0.96 ? '#d6efe4' : '#3dffa2';
          ctx.fillText(ch, i * FONT_SIZE, y);
        }
        if (y > height && Math.random() > 0.975) drops[i] = 0;
        drops[i]++;
      }
    };

    resize();
    window.addEventListener('resize', resize);

    if (reduceMotion) {
      // draw a single static frame
      for (let k = 0; k < 40; k++) draw(k * FRAME_MS * 2);
      cancelAnimationFrame(animId);
    } else {
      animId = requestAnimationFrame(draw);
    }

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animId);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="fixed inset-0 pointer-events-none opacity-[0.11] z-0" />;
};
