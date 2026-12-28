import { hexToRgb } from "./color";

/** Content uses the PDF drawing operators; every character is one byte. */
export interface PdfPage { width: number; height: number; content: string }
/** One palette index per pixel, from the top left. Drawn on a page as /Im0, /Im1… */
export interface PdfImage { width: number; height: number; colors: string[]; pixels: number[] }
export interface PdfDocument { title: string; pages: PdfPage[]; images: PdfImage[] }

/* ---------- Text: standard Helvetica with the Windows-1252 character set ---------- */
const CP1252 = new Map([..."€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ"].flatMap((c, i) => (c === "\0" ? [] : [[c, 0x80 + i] as const])));

function byteOf(char: string): number | undefined {
  const code = char.codePointAt(0) ?? 0;
  return (code >= 32 && code < 127) || (code >= 160 && code < 256) ? code : CP1252.get(char);
}

/** Text as it goes between parentheses in a page. Characters the font lacks, such as emoji, are left out. */
export function encodeText(text: string): string {
  let out = "";
  for (const char of text.normalize("NFC")) {
    const byte = byteOf(char);
    if (byte !== undefined) out += "()\\".includes(char) ? `\\${char}` : String.fromCharCode(byte);
  }
  return out;
}

/** Helvetica advance widths for characters 32 to 126, in thousandths of the font size. */
const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const WIDE = new Set("…—™‰ŒÆœæ©®¼½¾");

function units(text: string): number {
  let sum = 0;
  for (const char of text.normalize("NFC")) {
    if (byteOf(char) === undefined) continue;
    // An accented letter is as wide as its base letter.
    sum += WIDE.has(char) ? 1000 : WIDTHS[(char.normalize("NFD").codePointAt(0) ?? 0) - 32] ?? 584;
  }
  return sum;
}

export const textWidth = (text: string, size: number) => (units(text) * size) / 1000;

export function wrapText(text: string, size: number, maxWidth: number): string[] {
  const max = (maxWidth * 1000) / size, space = units(" ");
  const lines: string[] = [];
  let line = "", used = 0;
  const flush = () => { if (line) lines.push(line); line = ""; used = 0; };
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const width = units(word);
    if (line && used + space + width <= max) { line += ` ${word}`; used += space + width; continue; }
    flush();
    if (width <= max) { line = word; used = width; continue; }
    for (const char of word) {
      const w = units(char);
      if (used + w > max) flush();
      line += char; used += w;
    }
  }
  flush();
  return lines;
}

/* ---------- File ---------- */
function toBytes(text: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

async function deflate(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new CompressionStream("deflate");
  const writer = stream.writable.getWriter(), reader = stream.readable.getReader();
  const written = writer.write(data).then(() => writer.close());
  const parts: Uint8Array[] = [];
  for (let r = await reader.read(); !r.done; r = await reader.read()) parts.push(r.value);
  await written;
  return join(parts);
}

/** UTF-16, so the document title keeps every character of the name. */
function hexText(text: string): string {
  let out = "FEFF";
  for (let i = 0; i < text.length; i++) out += text.charCodeAt(i).toString(16).padStart(4, "0");
  return `<${out}>`;
}

export async function pdfBytes({ title, pages, images }: PdfDocument): Promise<Uint8Array<ArrayBuffer>> {
  const parts: Uint8Array[] = [], offsets: number[] = [];
  let size = 0;
  const put = (data: Uint8Array) => { parts.push(data); size += data.length; };
  const object = (body: string, stream?: Uint8Array) => {
    offsets.push(size);
    put(toBytes(`${offsets.length} 0 obj\n${body}\n`));
    if (stream) { put(toBytes("stream\n")); put(stream); put(toBytes("\nendstream\n")); }
    put(toBytes("endobj\n"));
  };
  const streamObject = async (dict: string, data: Uint8Array<ArrayBuffer>) => {
    const packed = typeof CompressionStream !== "undefined";
    const body = packed ? await deflate(data) : data;
    object(`<< ${dict}${packed ? " /Filter /FlateDecode" : ""} /Length ${body.length} >>`, body);
  };

  const FIRST_IMAGE = 6, firstPage = FIRST_IMAGE + images.length;
  // Bytes above 127 in the second line mark the file as binary.
  put(toBytes("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"));
  object("<< /Type /Catalog /Pages 2 0 R /Lang (es) >>");
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(" ")}] >>`);
  for (const font of ["Helvetica", "Helvetica-Bold"]) object(`<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`);
  object(`<< /Title ${hexText(title)} /Producer (Punto a Punto) >>`);
  for (const image of images) {
    const table = image.colors.map((hex) => hexToRgb(hex).map((n) => n.toString(16).padStart(2, "0")).join("")).join("");
    await streamObject(`/Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /BitsPerComponent 8 /ColorSpace [/Indexed /DeviceRGB ${image.colors.length - 1} <${table}>]`, Uint8Array.from(image.pixels));
  }
  const xobjects = images.map((_, i) => `/Im${i} ${FIRST_IMAGE + i} 0 R`).join(" ");
  for (const page of pages) {
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${xobjects} >> >> /Contents ${offsets.length + 2} 0 R >>`);
    await streamObject("", toBytes(page.content));
  }
  const xref = size;
  put(toBytes(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return join(parts);
}
