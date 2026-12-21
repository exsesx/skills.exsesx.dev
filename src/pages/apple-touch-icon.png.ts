import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { APIRoute } from "astro";

export const GET: APIRoute = async () => {
  const mark = await Bun.file("public/mark.svg").text();
  const square = mark
    .replace(' rx="8"', "")
    .replace("<svg ", '<svg width="180" height="180" ');
  const canvas = createCanvas(180, 180);
  canvas.getContext("2d").drawImage(await loadImage(Buffer.from(square)), 0, 0);

  return new Response(new Uint8Array(canvas.toBuffer("image/png")), {
    headers: { "Content-Type": "image/png" },
  });
};
