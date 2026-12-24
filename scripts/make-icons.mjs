// Generate fallback icons from the tracked hornero: node scripts/make-icons.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const paper = "#f4f1ea";
const moss = "#4f6b4a";
const out = new URL("../public/", import.meta.url);
const small = readFileSync(new URL("favicon.svg", out));

const render = (svg, px) => sharp(svg, { density: (72 * px) / 64 }).resize(px, px);

// An ICO of PNG images (read by every browser that still asks for one).
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ px, data }, i) => {
    const at = 6 + 16 * i;
    head[at] = px;
    head[at + 1] = px;
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(data.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((image) => image.data)]);
}

const sizes = await Promise.all([16, 32].map(async (px) => ({ px, data: await render(small, px).png().toBuffer() })));
writeFileSync(new URL("favicon.ico", out), ico(sizes));
await render(small, 180).flatten({ background: moss }).removeAlpha().png().toFile(fileURLToPath(new URL("apple-touch-icon.png", out)));
await render(small, 512).png().toFile(fileURLToPath(new URL("icon-512.png", out)));

const manifest = {
  name: "Lautaro Guebel",
  short_name: "LG",
  icons: [
    { src: "/favicon.svg", sizes: "any", type: "image/svg+xml" },
    { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
  ],
  theme_color: paper,
  background_color: paper,
  display: "browser",
};
writeFileSync(new URL("site.webmanifest", out), JSON.stringify(manifest, null, 2) + "\n");
