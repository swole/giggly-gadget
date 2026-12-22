// App icons: Giggle the egg on a banana leaf. Same artwork as components/ui/Yolk.tsx.
// Run from the repo root: node scripts/gen-icons.mjs
import sharp from "sharp";

const WHITE =
  "M58 6c17-4 33 3 42 17 6 9 15 13 16 28 1 14-8 20-11 32-4 16-19 28-37 28-14 0-21-7-33-8C18 101 4 90 4 72c0-12 8-17 9-29C14 24 33 11 58 6Z";

// The leaf fills the square: a midrib from corner to corner, veins off both sides of it.
const VEINS = Array.from({ length: 17 }, (_, i) => {
  const t = -60 + i * 40; // along the midrib
  return `<path d="M${t} ${512 - t}q190 -70 620 -6M${t} ${512 - t}q70 -190 6 -620"/>`;
}).join("");

// Maskable icons keep their artwork inside a centred circle 0.8 of the edge wide.
function svg(size) {
  const small = size <= 48;
  const egg = small ? 460 : 372;
  const off = (512 - egg) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#2d6431"/>
  ${small ? "" : `<g fill="none" stroke="#4a8447" stroke-width="7" stroke-linecap="round">${VEINS}</g><path d="M-10 522 522 -10" stroke="#a9c777" stroke-width="11"/>
  <g transform="translate(${off} ${off + 12}) scale(${egg / 120})"><path d="${WHITE}" fill="#17401b" opacity=".45"/></g>`}
  <g transform="translate(${off} ${off}) scale(${egg / 120})">
    <path d="${WHITE}" fill="#fff"/>
    <circle cx="60" cy="59" r="32" fill="#ffc22e"/>
    ${small ? "" : `<path d="M37 47c4-9 12-14 21-14" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/>
    <ellipse cx="42" cy="66" rx="5.5" ry="3.5" fill="#ff9a4d" opacity=".75"/><ellipse cx="78" cy="66" rx="5.5" ry="3.5" fill="#ff9a4d" opacity=".75"/>`}
    <g stroke="#2a2412" stroke-width="${small ? 6 : 3.8}" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M43 57c2.5-3.5 6.5-3.5 9 0M68 57c2.5-3.5 6.5-3.5 9 0"/>
      <path d="M50 66h20c0 7-4.4 11.5-10 11.5S50 73 50 66Z" fill="#2a2412"/>
    </g>
  </g>
</svg>`;
}

for (const [size, out] of [[192, "icon-192.png"], [512, "icon-512.png"], [180, "apple-touch-icon.png"], [32, "favicon-32.png"], [16, "favicon-16.png"], [32, "favicon.ico"]]) {
  await sharp(Buffer.from(svg(size))).png().toFile(`public/${out}`);
  console.log(`wrote public/${out}`);
}
