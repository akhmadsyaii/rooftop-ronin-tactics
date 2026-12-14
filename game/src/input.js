// Pointer and keyboard plumbing: converts browser events into canvas
// coordinates and key names, and hands them to the game. No game rules here.

export function attachInput(canvas, handlers) {
  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      px: ((event.clientX - rect.left) / rect.width) * canvas.width,
      py: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  canvas.addEventListener('pointermove', (event) => handlers.onMove(toCanvas(event)));
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handlers.onClick(toCanvas(event));
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (['Tab', ' ', 'Enter'].includes(event.key)) event.preventDefault();
    handlers.onKey(key);
  });
}

export function insideRect(px, py, rect) {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}
