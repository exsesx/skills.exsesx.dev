import { bindDrag } from "@ui-sdk/core";
import {
  createVelocityTracker,
  projectDistance,
  rubberBand,
  solveSpring,
} from "@ui-sdk/core/gesture";

type Segments = HTMLElementTagNameMap["ui-segmented-control"];

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function limit(value: number, magnitude: number) {
  return Math.max(-magnitude, Math.min(magnitude, value));
}

export function isPointer(source: string) {
  return source === "mouse" || source === "touch" || source === "pen";
}

function indicatorMotion(element: HTMLElement) {
  let frame = 0;

  function move(x: number) {
    element.style.translate = `${x}px var(--segmented-control-indicator-top)`;
  }

  function reset() {
    cancelAnimationFrame(frame);
    element.style.removeProperty("translate");
    element.removeAttribute("data-tracking");
  }

  function grab() {
    cancelAnimationFrame(frame);
    element.setAttribute("data-tracking", "");
  }

  function settle(from: number, to: number, velocity: number) {
    if (reducedMotion.matches) return reset();

    grab();
    move(from);

    const speed = limit(velocity, Math.abs(from - to) / 40);
    const spring = solveSpring(0.23, 1, from - to, speed);
    const start = performance.now();

    function tick(now: number) {
      const time = Math.max(0, now - start);
      const offset = spring.position(time);

      if (Math.abs(offset) < 0.25 && Math.abs(spring.velocity(time)) < 0.01)
        return reset();

      move(to + offset);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
  }

  return { grab, move, reset, settle };
}

export function enableSegments(
  control: Segments,
  onChange: (value: string, source: string) => void,
) {
  const indicator = control.querySelector("ui-segmented-control-indicator")!;
  const motion = indicatorMotion(indicator);
  let dragging = false;

  control.addEventListener("valuechange", ({ detail }) => {
    const source = dragging ? "touch" : detail.source;

    control.toggleAttribute("data-pointer", isPointer(source));
    if (!dragging) motion.reset();

    onChange(String(detail.value), source);
  });

  // Safari can turn an ongoing horizontal drag into page scroll when the thumb drifts vertically.
  control.addEventListener(
    "touchmove",
    (event) => {
      if (dragging && event.touches.length === 1 && event.cancelable)
        event.preventDefault();
    },
    { passive: false },
  );

  control.addEventListener("pointerdown", (down) => {
    if (down.pointerType !== "touch" || !down.isPrimary) return;
    if (Math.min(down.clientX, innerWidth - down.clientX) < 24) return;

    const left = control.getBoundingClientRect().left;
    const stops = [...control.querySelectorAll("ui-segmented-control-item")]
      .filter((item) => item.offsetWidth && !item.hasAttribute("data-disabled"))
      .map((item) => ({ item, x: item.getBoundingClientRect().left - left }));
    const current = stops.find(({ item }) =>
      item.hasAttribute("data-checked"),
    )!;
    const first = stops[0]!.x;
    const last = stops.at(-1)!.x;
    const maxThrow = current.item.offsetWidth / 4;
    const tracker = createVelocityTracker();
    const nearest = (x: number) =>
      stops.reduce((a, b) => (Math.abs(a.x - x) <= Math.abs(b.x - x) ? a : b));
    let origin = 0;
    let x = 0;
    let preview = current;

    tracker.add(down.timeStamp, down.clientX);
    bindDrag(control, down, {
      threshold: 7,
      cancelOnEscape: true,
      onStart(event) {
        const dx = Math.abs(event.clientX - down.clientX);
        const dy = Math.abs(event.clientY - down.clientY);

        if (dx <= dy * 1.4) return false;

        origin = current.item.contains(down.target as Node)
          ? indicator.getBoundingClientRect().left - left
          : down.clientX - left - current.item.offsetWidth / 2;
        dragging = true;
        preview.item.setAttribute("data-preview", "");
        motion.grab();

        return true;
      },
      onMove({ x: clientX, event }) {
        tracker.add(event.timeStamp, clientX);
        x = origin + clientX - down.clientX;

        if (x < first) x = first - rubberBand(first - x, 6);
        if (x > last) x = last + rubberBand(x - last, 6);

        const next = nearest(x);

        if (preview !== next) {
          preview.item.removeAttribute("data-preview");
          next.item.setAttribute("data-preview", "");
          preview = next;
        }

        motion.move(x);
      },
      onEnd(event, canceled) {
        if (!dragging) return;

        const velocity = canceled ? 0 : tracker.velocity(event.timeStamp);
        const projected = x + limit(projectDistance(velocity, 0.985), maxThrow);
        const target = canceled ? current : nearest(projected);

        if (target !== current) {
          control.api.setValue(target.item.value!, {
            reason: "item-press",
            event,
          });
          if (control.contains(document.activeElement))
            target.item.focus({ preventScroll: true });
        }

        dragging = false;
        preview.item.removeAttribute("data-preview");
        motion.settle(x, target.x, velocity);
      },
    });
  });
}
