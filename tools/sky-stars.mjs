// Converts the Yale Bright Star Catalogue (5th revised edition, ASCII "ybsc5")
// into the compact binary the ground view loads: public/assets/stars/bsc5.bin.
//   node tools/sky-stars.mjs <path/to/ybsc5> [maxMag=6.5]
// Source: http://tdc-www.harvard.edu/catalogs/bsc5.html (Hoffleit & Warren 1991, NASA ADC V/50).
//
// Format (little-endian):
//   bytes 0-3  "YBS1"
//   bytes 4-7  uint32 star count
//   then per star, 8 bytes, brightest first:
//     uint16 RA   (J2000)  RA / 2π * 65536
//     int16  Dec  (J2000)  Dec / (π/2) * 32767
//     int16  Vmag * 100
//     int16  B-V  * 1000   (missing B-V stored as 0.6, a sun-like white)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [, , src, maxArg] = process.argv;
if (!src) { console.error('usage: node tools/sky-stars.mjs <ybsc5> [maxMag]'); process.exit(2); }
const maxMag = Number(maxArg ?? 6.5);
const col = (line, a, b) => line.slice(a - 1, b).trim();
const stars = [];
for (const line of readFileSync(src, 'latin1').split('\n')) {
  if (line.length < 107) continue;
  const rah = col(line, 76, 77), vmag = col(line, 103, 107);
  if (!rah || !vmag) continue; // a few entries (novae, non-stellar) have no position or magnitude
  const ra = ((+rah + +col(line, 78, 79) / 60 + +col(line, 80, 83) / 3600) * 15) * Math.PI / 180;
  const sign = col(line, 84, 84) === '-' ? -1 : 1;
  const dec = sign * (+col(line, 85, 86) + +col(line, 87, 88) / 60 + +col(line, 89, 90) / 3600) * Math.PI / 180;
  const mag = +vmag;
  if (!(mag <= maxMag)) continue;
  const bvs = col(line, 110, 114);
  const bv = bvs === '' ? 0.6 : +bvs;
  stars.push({ ra, dec, mag, bv });
}
stars.sort((a, b) => a.mag - b.mag);
const buf = Buffer.alloc(8 + stars.length * 8);
buf.write('YBS1', 0, 'latin1');
buf.writeUInt32LE(stars.length, 4);
stars.forEach((s, i) => {
  const o = 8 + i * 8;
  buf.writeUInt16LE(Math.round(s.ra / (2 * Math.PI) * 65536) % 65536, o);
  buf.writeInt16LE(Math.round(s.dec / (Math.PI / 2) * 32767), o + 2);
  buf.writeInt16LE(Math.round(s.mag * 100), o + 4);
  buf.writeInt16LE(Math.round(Math.max(-0.5, Math.min(2.5, s.bv)) * 1000), o + 6);
});
const out = fileURLToPath(new URL('../public/assets/stars/bsc5.bin', import.meta.url));
writeFileSync(out, buf);
console.log(`${stars.length} stars to mag ${maxMag}, ${buf.length} bytes -> ${out}`);
