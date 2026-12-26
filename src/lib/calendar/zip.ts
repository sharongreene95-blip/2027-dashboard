/** Google Calendar exports a .zip with one .ics file per calendar. */

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const STORED = 0;
const DEFLATED = 8;

export interface TextFile {
  name: string;
  text: string;
}

export const isZip = (bytes: Uint8Array) => bytes[0] === 0x50 && bytes[1] === 0x4b;

export async function unzip(bytes: Uint8Array<ArrayBuffer>, wanted: RegExp): Promise<TextFile[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== END_OF_DIRECTORY) end--;
  if (end < 0) throw new Error("That .zip file couldn’t be opened.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files: TextFile[] = [];
  for (let i = 0; i < count && view.getUint32(at, true) === DIRECTORY_ENTRY; i++) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const header = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + extra;
    if (!wanted.test(name)) continue;
    if (method !== STORED && method !== DEFLATED) throw new Error("That .zip file couldn’t be opened.");
    const start = header + 30 + view.getUint16(header + 26, true) + view.getUint16(header + 28, true);
    const data = new Blob([bytes.subarray(start, start + size)]);
    const plain = method === STORED ? data : new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw")));
    files.push({ name, text: await plain.text() });
  }
  return files;
}
