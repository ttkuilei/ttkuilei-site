// Small MD5 implementation for Bilibili's public WBI request signature.
const K = Array.from({ length: 64 }, (_, index) => Math.floor(Math.abs(Math.sin(index + 1)) * 0x100000000) >>> 0);
const S = [7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];

function rotate(value, bits) {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function littleEndianHex(value) {
  let output = "";
  for (let shift = 0; shift < 32; shift += 8) output += ((value >>> shift) & 0xff).toString(16).padStart(2, "0");
  return output;
}

export function md5(text) {
  const bytes = new TextEncoder().encode(text);
  const totalLength = (((bytes.length + 8) >> 6) + 1) * 64;
  const data = new Uint8Array(totalLength);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const bitLength = BigInt(bytes.length) * 8n;
  for (let index = 0; index < 8; index += 1) data[totalLength - 8 + index] = Number((bitLength >> BigInt(index * 8)) & 0xffn);

  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476;
  const words = new Uint32Array(16);
  for (let offset = 0; offset < totalLength; offset += 64) {
    for (let index = 0; index < 16; index += 1) {
      const position = offset + index * 4;
      words[index] = (data[position] | (data[position + 1] << 8) | (data[position + 2] << 16) | (data[position + 3] << 24)) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3;
    for (let index = 0; index < 64; index += 1) {
      let f, g;
      if (index < 16) { f = (b & c) | (~b & d); g = index; }
      else if (index < 32) { f = (d & b) | (~d & c); g = (5 * index + 1) % 16; }
      else if (index < 48) { f = b ^ c ^ d; g = (3 * index + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * index) % 16; }
      const next = d;
      d = c;
      c = b;
      b = (b + rotate((a + f + K[index] + words[g]) >>> 0, S[index])) >>> 0;
      a = next;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
  }
  return littleEndianHex(h0) + littleEndianHex(h1) + littleEndianHex(h2) + littleEndianHex(h3);
}
