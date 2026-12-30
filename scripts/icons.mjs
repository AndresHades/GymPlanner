// Genera los iconos de la app a partir de un único dibujo: un disco de 25 kg visto de frente.
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const plate = (r) => `
  <g transform="translate(256 256) scale(${r / 200})">
    <circle r="200" fill="#fff"/>
    <circle r="168" fill="none" stroke="#c41e2e" stroke-width="10"/>
    <circle r="92" fill="#c41e2e"/>
    <circle r="58" fill="#fff"/>
    <circle r="27" fill="#17181a"/>
    ${[0, 120, 240].map((a) => `<rect x="-26" y="-150" width="52" height="30" rx="15" fill="#c41e2e" transform="rotate(${a})"/>`).join('')}
  </g>`
const svg = (radius, corner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${corner}" fill="#c41e2e"/>${plate(radius)}</svg>`

const rounded = svg(190, 112)
await writeFile('public/favicon.svg', rounded)
const png = (src, size, name) => sharp(Buffer.from(src), { density: 300 }).resize(size, size).png().toFile(`public/${name}`)
await Promise.all([
  png(rounded, 192, 'icon-192.png'),
  png(rounded, 512, 'icon-512.png'),
  // Android recorta el icono «maskable»: el dibujo cabe en el 80 % central.
  png(svg(160, 0), 512, 'icon-maskable-512.png'),
  png(svg(180, 0), 180, 'apple-touch-icon.png'),
])
