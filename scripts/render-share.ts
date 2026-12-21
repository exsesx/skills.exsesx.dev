import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import { mkdir } from "node:fs/promises";

const width = 1200;
const height = 630;
const fps = 60;
const duration = 4.8;
const scale = 2;
const takeoff = 0.1;
const landing = 0.84;
const flight = landing - takeoff;
const launchSpeed = 4 / flight;
const font =
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";

if (!GlobalFonts.registerFromPath(font, "Keepfile")) {
  throw new Error("Could not load Inter for the share card");
}

const svg = await Bun.file("public/stack.svg").text();
const defs = svg
  .split("</defs>")[0]!
  .replace("<svg ", '<svg width="1440" height="1168" ');

async function plate(id: string) {
  const layer = `${defs}</defs><use xlink:href="#${id}"/></svg>`;

  return loadImage(Buffer.from(layer));
}

const [cover, layer] = await Promise.all([plate("cover"), plate("layer")]);
const baseDelay = 5 / fps;
const plates = [
  { image: layer, offset: 72, travel: 16, delay: baseDelay },
  { image: layer, offset: 36, travel: 28, delay: 3 / fps },
  { image: cover, offset: 0, travel: 40, delay: 0 },
];
const background = createCanvas(width * scale, height * scale);
const art = background.getContext("2d");
art.scale(scale, scale);

const field = art.createRadialGradient(940, 665, 0, 940, 665, 995);
field.addColorStop(0, "#ac96ff");
field.addColorStop(0.31, "#6643ef");
field.addColorStop(0.54, "#2c1a7d");
field.addColorStop(0.83, "#110e2a");
field.addColorStop(1, "#0b0a1c");
art.fillStyle = field;
art.fillRect(0, 0, width, height);

art.save();
art.globalCompositeOperation = "soft-light";
art.fillStyle = art.createPattern(
  await loadImage("public/grain.svg"),
  "repeat",
)!;
art.fillRect(0, 0, width, height);
art.restore();

art.save();
art.translate(70, 282);
art.transform(1, 0, -0.16, 1, 0, 0);
art.font = "705 138px Keepfile";
art.letterSpacing = "-6.5px";
art.fillStyle = "#f6f5ff";
art.fillText("Keepfile", 0, 0);
art.restore();
art.font = "440 43px Keepfile";
art.letterSpacing = "-1px";
art.fillStyle = "#e4e0ff";
art.fillText("Oleh Vanin’s agent skills", 76, 376);

const canvas = createCanvas(background.width, background.height);
const ctx = canvas.getContext("2d");
ctx.scale(scale, scale);

const colors = ctx.createLinearGradient(0, 0, width, 0);
colors.addColorStop(0, "#bbaaff");
colors.addColorStop(0.27, "#9f97ff");
colors.addColorStop(0.49, "#72d3ff");
colors.addColorStop(0.7, "#96e7ff");
colors.addColorStop(0.86, "#ffcb91");
colors.addColorStop(1, "#ffb479");

// Each plate compresses, follows a parabolic arc and settles with a damped rebound.
function lift(t: number) {
  if (t <= 0 || t >= 2) return 0;

  if (t < takeoff) {
    const progress = t / takeoff;

    return launchSpeed * (t - takeoff) * progress ** 2;
  }

  if (t <= landing) return 1 - ((2 * (t - takeoff)) / flight - 1) ** 2;

  const elapsed = t - landing;

  return (-launchSpeed / 24) * Math.sin(24 * elapsed) * Math.exp(-8 * elapsed);
}

function frame(seconds: number) {
  const strength = seconds < duration / 2 ? 1 : 0.78;
  const t = (seconds % (duration / 2)) / Math.sqrt(strength);
  const baseLift = strength * lift(t - baseDelay);

  ctx.drawImage(background, 0, 0, width, height);
  ctx.save();
  ctx.translate(910, 454);
  ctx.scale(1, 0.31);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 265);
  shadow.addColorStop(0, `rgba(9, 4, 45, ${0.8 - 0.3 * baseLift})`);
  shadow.addColorStop(1, "rgba(9, 4, 45, 0)");
  ctx.fillStyle = shadow;
  ctx.fillRect(-265, -265, 530, 530);
  ctx.restore();

  ctx.save();
  ctx.translate(900, 296);
  ctx.rotate(((-8 + 5 * strength * lift(t)) * Math.PI) / 180);
  ctx.scale(1.63, 1.63);

  for (const { image, offset, travel, delay } of plates) {
    const dy = travel * strength * lift(t - delay);

    ctx.drawImage(image, -180, -145 + offset - dy, 360, 292);
  }

  ctx.restore();
  ctx.fillStyle = colors;

  // The ripple starts below the stack on landing. No catalog data enters the animation.
  for (let x = 5; x < width; x += 10) {
    const u = x / width;
    const swell = 12 * Math.cos(2 * Math.PI * (u * 1.4 - seconds / duration));
    const distance = Math.abs(u - 0.75);
    const phase = (t - landing - baseDelay - 0.05 - distance) / 0.14;
    const ripple = 22 * strength * Math.exp(-phase * phase);
    const bar = 90 - u * 42 + swell + ripple;
    ctx.beginPath();
    ctx.roundRect(x - 3, height - bar, 6, bar + 4, 3);
    ctx.fill();
  }
}

await mkdir("public/og", { recursive: true });
const encoder = Bun.spawn(
  [
    "ffmpeg",
    "-loglevel",
    "error",
    "-y",
    "-f",
    "rawvideo",
    "-pixel_format",
    "rgba",
    "-video_size",
    `${canvas.width}x${canvas.height}`,
    "-framerate",
    String(fps),
    "-i",
    "pipe:0",
    "-vf",
    `scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "slow",
    "-crf",
    "17",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-movflags",
    "+faststart",
    "-an",
    "public/og/keepfile.mp4",
    "-vf",
    `scale=${width}:${height}:flags=lanczos`,
    "-frames:v",
    "1",
    "-q:v",
    "2",
    "public/og/catalog.jpg",
  ],
  { stdin: "pipe", stderr: "inherit" },
);

for (let i = 0; i < fps * duration; i++) {
  frame(i / fps);
  encoder.stdin.write(canvas.data());
  await encoder.stdin.flush();
}

await encoder.stdin.end();

if ((await encoder.exited) !== 0)
  throw new Error("FFmpeg could not encode the share card");
