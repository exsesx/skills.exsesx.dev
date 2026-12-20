import { bindDrag } from "@ui-sdk/core";
import { createVelocityTracker, projectDistance, rubberBand, solveSpring } from "@ui-sdk/core/gesture";

type Segments = HTMLElementTagNameMap["ui-segmented-control"];
type Drag = {
  move: (distance: number) => void;
  end: (event: PointerEvent, velocity: number, canceled: boolean) => void;
};

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function limit(value: number, magnitude: number) {
  return Math.max(-magnitude, Math.min(magnitude, value));
}

export function isPointer(source: string) {
  return source === "mouse" || source === "touch" || source === "pen";
}

export function horizontalDrag(surface: HTMLElement, start: (down: PointerEvent) => Drag) {
  surface.addEventListener("pointerdown", (down) => {
    if (down.pointerType !== "touch" || !down.isPrimary) return;
    if (Math.min(down.clientX, innerWidth - down.clientX) < 24) return;

    let drag: Drag | undefined;
    const tracker = createVelocityTracker();
    tracker.add(down.timeStamp, down.clientX);

    bindDrag(surface, down, {
      threshold: 9,
      cancelOnEscape: true,
      onStart(event) {
        const dx = Math.abs(event.clientX - down.clientX);
        const dy = Math.abs(event.clientY - down.clientY);

        if (dx <= dy * 1.5) return false;

        drag = start(down);

        return true;
      },
      onMove({ x, event }) {
        tracker.add(event.timeStamp, x);
        drag?.move(x - down.clientX);
      },
      onEnd(event, canceled) {
        drag?.end(event, canceled ? 0 : tracker.velocity(event.timeStamp), canceled);
      },
    });
  });
}

export function horizontalMotion(element: HTMLElement, top = "0px") {
  let frame = 0;

  function move(x: number) {
    element.style.translate = `${x}px ${top}`;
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

  function settle(from: number, to = 0, velocity = 0) {
    if (reducedMotion.matches) return reset();

    grab();
    move(from);

    const speed = limit(velocity, Math.abs(from - to) / 40);
    const spring = solveSpring(0.23, 1, from - to, speed);
    const start = performance.now();

    function tick(now: number) {
      const time = Math.max(0, now - start);
      const offset = spring.position(time);

      if (Math.abs(offset) < 0.25 && Math.abs(spring.velocity(time)) < 0.01) return reset();

      move(to + offset);
      frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
  }

  return { grab, move, reset, settle };
}

export function enableSegments(control: Segments, onChange: (value: string, source: string) => void) {
  const indicator = control.querySelector("ui-segmented-control-indicator")!;
  const motion = horizontalMotion(indicator, "var(--segmented-control-indicator-top)");

  control.addEventListener("valuechange", ({ detail }) => {
    const { event } = detail;
    const source = event instanceof PointerEvent && event.pointerType === "touch" ? "touch" : detail.source;

    control.toggleAttribute("data-pointer", isPointer(source));
    if (event?.type !== "pointerup") motion.reset();

    onChange(String(detail.value), source);
  });

  horizontalDrag(control, (down) => {
    const left = control.getBoundingClientRect().left;
    const stops = [...control.querySelectorAll("ui-segmented-control-item")]
      .filter((item) => item.offsetWidth && !item.hasAttribute("data-disabled"))
      .map((item) => ({ item, x: item.getBoundingClientRect().left - left }));
    const current = stops.find(({ item }) => item.hasAttribute("data-checked"))!;
    const first = stops[0]!.x;
    const last = stops.at(-1)!.x;
    const maxThrow = current.item.offsetWidth / 4;
    const touched = stops.find(({ item }) => item.contains(down.target as Node));
    const origin = touched && touched !== current ? touched.x : indicator.getBoundingClientRect().left - left;
    let x = origin;

    motion.grab();

    return {
      move(distance) {
        x = origin + distance;
        if (x < first) x = first - rubberBand(first - x, 8);
        if (x > last) x = last + rubberBand(x - last, 8);

        motion.move(x);
      },
      end(event, velocity, canceled) {
        const projected = x + limit(projectDistance(velocity, 0.985), maxThrow);
        const distance = (stop: typeof current) => Math.abs(stop.x - projected);
        const target = canceled ? current : stops.reduce((a, b) => distance(a) <= distance(b) ? a : b);

        if (target !== current) {
          control.api.setValue(target.item.value!, { reason: "item-press", event });
          if (control.contains(document.activeElement)) target.item.focus({ preventScroll: true });
        }

        motion.settle(x, target.x, velocity);
      },
    };
  });
}
