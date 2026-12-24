import { wheelZoomFactor } from './wheel.ts';

export type PinchZoomHandler = (factor: number, clientX: number, clientY: number) => void;

// Safari's non-standard trackpad pinch events; `scale` is cumulative since gesturestart
interface GestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

/**
 * Ctrl/cmd + wheel and trackpad pinch zoom at the pointer. Chrome and Firefox report a pinch as ctrl + wheel, Safari as
 * gesture events. Events are folded into one call per animation frame: a trackpad sends far more events than frames,
 * and each zoom re-lays out the content. Returns a function that removes the listeners.
 */
export function listenPinchZoom(target: HTMLElement, onZoom: PinchZoomHandler): () => void {
  let factor = 1;
  let x = 0;
  let y = 0;
  let frame = 0;
  let gestureScale: number | null = null;

  const queue = (change: number, clientX: number, clientY: number): void => {
    factor *= change;
    x = clientX;
    y = clientY;
    if (frame !== 0) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const total = factor;
      factor = 1;
      onZoom(total, x, y);
    });
  };

  const onWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey && !event.metaKey) return; // plain wheel scrolls
    // Also stops the browser's page zoom
    event.preventDefault();
    // A Safari pinch already arrives as gesture events
    if (gestureScale !== null) return;
    queue(wheelZoomFactor(event), event.clientX, event.clientY);
  };
  const onGestureStart = (event: Event): void => {
    event.preventDefault();
    gestureScale = 1;
  };
  const onGestureChange = (event: Event): void => {
    event.preventDefault();
    const { scale, clientX, clientY } = event as GestureEvent;
    if (gestureScale !== null && gestureScale > 0 && scale > 0) queue(scale / gestureScale, clientX, clientY);
    gestureScale = scale;
  };
  const onGestureEnd = (): void => {
    gestureScale = null;
  };

  target.addEventListener('wheel', onWheel, { passive: false });
  target.addEventListener('gesturestart', onGestureStart);
  target.addEventListener('gesturechange', onGestureChange);
  target.addEventListener('gestureend', onGestureEnd);
  return () => {
    target.removeEventListener('wheel', onWheel);
    target.removeEventListener('gesturestart', onGestureStart);
    target.removeEventListener('gesturechange', onGestureChange);
    target.removeEventListener('gestureend', onGestureEnd);
    cancelAnimationFrame(frame);
    frame = 0;
  };
}
