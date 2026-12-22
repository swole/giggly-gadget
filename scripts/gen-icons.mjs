// App icons: Giggle the egg on speckled cobalt. Same artwork as components/ui/Yolk.tsx.
// Run from the repo root: node scripts/gen-icons.mjs
import sharp from "sharp";

const WHITE =
  "M58 6c17-4 33 3 42 17 6 9 15 13 16 28 1 14-8 20-11 32-4 16-19 28-37 28-14 0-21-7-33-8C18 101 4 90 4 72c0-12 8-17 9-29C14 24 33 11 58 6Z";

// Maskable icons keep their artwork inside a centred circle 0.8 of the edge wide.
function svg(size) {
  const specks = [[30, 40, 5], [96, 22, 3], [170, 48, 6], [240, 24, 4], [330, 44, 5], [420, 22, 4], [482, 70, 5], [24, 130, 4], [486, 180, 4], [18, 250, 6], [494, 300, 5], [28, 372, 4], [470, 400, 6], [60, 460, 5], [150, 492, 4], [262, 484, 5], [366, 494, 4], [450, 474, 3]];
  const small = size <= 48;
  const egg = small ? 460 : 372;
  const off = (512 - egg) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#1f3fc4"/>
  ${small ? "" : specks.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".42"/>`).join("")}
  <g transform="translate(${off} ${off}) scale(${egg / 120})">
    <path d="${WHITE}" fill="#fff"/>
    <circle cx="60" cy="59" r="32" fill="#ffc22e"/>
    ${small ? "" : `<path d="M37 47c4-9 12-14 21-14" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/>
    <ellipse cx="42" cy="66" rx="5.5" ry="3.5" fill="#ff9a4d" opacity=".75"/><ellipse cx="78" cy="66" rx="5.5" ry="3.5" fill="#ff9a4d" opacity=".75"/>`}
    <g stroke="#101b4b" stroke-width="${small ? 6 : 3.8}" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M43 57c2.5-3.5 6.5-3.5 9 0M68 57c2.5-3.5 6.5-3.5 9 0"/>
      <path d="M50 66h20c0 7-4.4 11.5-10 11.5S50 73 50 66Z" fill="#101b4b"/>
    </g>
  </g>
</svg>`;
}

for (const [size, out] of [[192, "icon-192.png"], [512, "icon-512.png"], [180, "apple-touch-icon.png"], [32, "favicon-32.png"], [16, "favicon-16.png"], [32, "favicon.ico"]]) {
  await sharp(Buffer.from(svg(size))).png().toFile(`public/${out}`);
  console.log(`wrote public/${out}`);
}
