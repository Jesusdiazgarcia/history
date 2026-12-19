// Dice Box dibuja cada fotograma sobre fondo transparente. Acumulamos su
// silueta detrás del WebGL para seguir todos los dados, incluso los del d100.
export function startDiceTrail(source, canvas, color) {
  const ctx = canvas?.getContext('2d');
  if (!ctx || !source || !source.width || !source.height) return;
  canvas.width = Math.min(400, source.width);
  canvas.height = Math.round(canvas.width * source.height / source.width);
  const { width, height } = canvas;
  const light = ctx.createLinearGradient(0, height, width, 0);
  light.addColorStop(0, color);
  light.addColorStop(.5, '#fff8db');
  light.addColorStop(1, color);
  let last = 0;
  let frame;
  function draw(now) {
    if (now - last >= 24) {
      // La vida de la estela es independiente de la tasa de refresco.
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,' + (1 - Math.exp((last - now) / 125)) + ')';
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(source, 0, 0, width, height);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, width, height);
      last = now;
    }
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    ctx.clearRect(0, 0, width, height);
  };
}
