/**
 * Generates a simple teal app icon PNG for tray / packaging.
 * Run: node scripts/generate-icon.mjs
 */
import { writeFileSync, mkdirSync } from 'fs'
import { deflateSync } from 'zlib'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = join(__dirname, '..', 'resources')
mkdirSync(outDir, { recursive: true })

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = c & 1 ? (0xedb88320 ^ (c >>> 1)) : c >>> 1
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type)
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  const crcVal = crc32(Buffer.concat([typeBuf, data]))
  crc.writeUInt32BE(crcVal)
  return Buffer.concat([len, typeBuf, data, crc])
}

function png(size, rgbaFn) {
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1)
    raw[row] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = rgbaFn(x, y, size)
      const i = row + 1 + x * 4
      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
      raw[i + 3] = a
    }
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function draw(x, y, size) {
  const cx = (size - 1) / 2
  const cy = (size - 1) / 2
  const dx = x - cx
  const dy = y - cy
  const dist = Math.sqrt(dx * dx + dy * dy)
  const r = size * 0.42
  if (dist > r) return [0, 0, 0, 0]
  // soft teal disc with lighter core
  const t = dist / r
  const R = Math.round(15 + (61 - 15) * (1 - t) * 0.35)
  const G = Math.round(107 + (186 - 107) * (1 - t) * 0.45)
  const B = Math.round(92 + (163 - 92) * (1 - t) * 0.4)
  const edge = Math.max(0, Math.min(1, (r - dist) * 2))
  return [R, G, B, Math.round(255 * edge)]
}

for (const size of [16, 32, 256]) {
  const buf = png(size, draw)
  writeFileSync(join(outDir, `icon-${size}.png`), buf)
}

writeFileSync(join(outDir, 'icon.png'), png(256, draw))
console.log('Wrote resources/icon.png and sized variants')
