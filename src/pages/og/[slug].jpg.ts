import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";
import type { APIRoute } from "astro";
import { siteRoot } from "../../lib/urls";
import { skillPaths } from "../../lib/catalog";
import type { Skill } from "../../lib/schema";

export async function getStaticPaths() {
  return [{ params: { slug: "catalog" } }, ...await skillPaths()];
}

const font = "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2";

if (!GlobalFonts.registerFromPath(font, "Keepfile")) {
  throw new Error("Could not load Inter for social images");
}

const stack = await loadImage("public/stack.svg");

export const GET: APIRoute<{ skill?: Skill }> = ({ props: { skill }, url }) => {
  const canvas = createCanvas(1200, 630);
  const ctx = canvas.getContext("2d");
  const field = ctx.createRadialGradient(925, 720, 10, 925, 720, 830);
  field.addColorStop(0, "#c4acff");
  field.addColorStop(0.35, "#7353fb");
  field.addColorStop(0.61, "#37219e");
  field.addColorStop(1, "#0b0a1c");
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.drawImage(stack, 620, 76, 610, 495);

  ctx.fillStyle = "#f5f3ff";
  ctx.save();
  ctx.transform(1, 0, -0.15, 1, 0, 0);
  ctx.font = "710 46px Keepfile";
  ctx.fillText("Keepfile", 84, 109);
  ctx.restore();

  const heading = skill?.id ?? "Skills I keep";
  let size = 97;

  do {
    ctx.font = `560 ${size}px Keepfile`;
    size -= 2;
  } while (ctx.measureText(heading).width > 625);

  ctx.fillText(heading, 66, 316);
  ctx.fillStyle = "#e7e6ff";
  ctx.font = "420 32px Keepfile";
  ctx.fillText(skill ? `${skill.category}   /   ${skill.access}` : "Oleh Vanin’s agent skills", 70, 382);
  ctx.font = "460 26px Keepfile";
  const root = siteRoot(url);
  ctx.fillText(root.host + root.pathname.slice(0, -1), 70, 560, 600);

  return new Response(new Uint8Array(canvas.toBuffer("image/jpeg", 90)), {
    headers: { "Content-Type": "image/jpeg" },
  });
};
