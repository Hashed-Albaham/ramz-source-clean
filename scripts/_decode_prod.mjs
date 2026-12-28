import { PNG } from 'pngjs';
import jsQR from 'jsqr';
import { writeFileSync } from 'node:fs';

const res = await fetch('https://ramz.page/qr-demo.png');
const buf = Buffer.from(await res.arrayBuffer());
writeFileSync('/tmp/prod-hero.png', buf);
const png = PNG.sync.read(buf);
const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
console.log('status', res.status, 'content-type', res.headers.get('content-type'), 'size', png.width + 'x' + png.height);
console.log('payload', code ? code.data : 'DECODE FAILED');
