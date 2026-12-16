// Leave Ctrl+wheel (including trackpad pinch) to the kit. Group small pixel
// deltas into steps and ignore the inertial tail after a trackpad swipe.
export function wheelPager(prev: () => void, next: () => void): (event: WheelEvent) => void {
  let total = 0;
  let last = -Infinity;
  let stepped = false;
  return (event) => {
    const { ctrlKey, deltaMode, deltaY, timeStamp } = event;
    if (ctrlKey || !deltaY || Math.abs(event.deltaX) > Math.abs(deltaY)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const notch = deltaMode !== 0 || Math.abs(deltaY) >= 100;
    if (timeStamp - last > 140 || total * deltaY < 0) {
      total = 0;
      stepped = false;
    }
    last = timeStamp;
    if (stepped && !notch) return;
    total += deltaY;
    if (!notch && Math.abs(total) < 48) return;
    stepped = true;
    if (deltaY > 0) next();
    else prev();
  };
}
