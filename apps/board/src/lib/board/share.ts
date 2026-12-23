import { cloneWidgetInstances, isPortableBoardDocumentV1 } from "./document";
import type { PortableBoardDocumentV1, WidgetInstance } from "./types";

/**
 * A board packed into the part of an address after `#`. Browsers never send
 * that part to the server, so a shared board is not stored or logged anywhere
 * by us. It is in the link though, and links get forwarded, so whatever may be
 * sensitive is left out.
 */
const HASH_PREFIX = "#tavla=";
/** Longer links are cut off by some chat and mail programs. */
const MAX_LINK_LENGTH = 16_000;
/** Links come from anyone. A tiny one could otherwise unpack to fill the memory. */
const MAX_UNPACKED_BYTES = 2_000_000;

type OmittedContent = "namnlistor" | "bilder" | "Trelson-koder";

export type SharedBoard = { url: string; omitted: OmittedContent[] };

export class LinkTooLongError extends Error {}

function removeSensitive(widget: WidgetInstance): OmittedContent | null {
  if (widget.type === "randomName" || widget.type === "groups") {
    const hadNames = Boolean(widget.nameList?.trim());
    delete widget.nameList;
    delete widget.pickerCurrent;
    delete widget.pickerRemaining;
    delete widget.groupResult;
    return hadNames ? "namnlistor" : null;
  }
  if (widget.type === "image") {
    const hadImage = widget.imageSrc !== undefined;
    delete widget.imageSrc;
    return hadImage ? "bilder" : null;
  }
  if (widget.type === "trelson") {
    const hadPins = Object.values(widget.trelsonPins ?? {}).some(Boolean);
    delete widget.trelsonPins;
    return hadPins ? "Trelson-koder" : null;
  }
  return null;
}

async function pipe(bytes: Uint8Array<ArrayBuffer>, transform: GenericTransformStream) {
  const reader = (new Blob([bytes]).stream().pipeThrough(transform) as ReadableStream).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;

  for (;;) {
    const { done, value } = (await reader.read()) as ReadableStreamReadResult<
      Uint8Array<ArrayBuffer>
    >;
    if (done) return new Uint8Array(await new Blob(chunks).arrayBuffer());

    size += value.length;
    if (size > MAX_UNPACKED_BYTES) {
      await reader.cancel();
      throw new Error("The shared board is too large");
    }
    chunks.push(value);
  }
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(text: string) {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** Link to a copy of the board. `origin` is the address of the app. */
export async function createShareLink(
  document: PortableBoardDocumentV1,
  origin: string,
): Promise<SharedBoard> {
  const widgets = cloneWidgetInstances(document.widgets);
  const omitted = new Set(widgets.map(removeSensitive).filter((content) => content !== null));

  const json = JSON.stringify({ version: 1, board: document.board, widgets });
  const bytes = new TextEncoder().encode(json);
  // Repetitive text gives a short link that nobody could open.
  if (bytes.length > MAX_UNPACKED_BYTES) throw new LinkTooLongError();

  const packed = await pipe(bytes, new CompressionStream("deflate-raw") as GenericTransformStream);
  const url = `${origin}/${HASH_PREFIX}${toBase64Url(packed)}`;
  if (url.length > MAX_LINK_LENGTH) throw new LinkTooLongError();

  return { url, omitted: [...omitted] };
}

export function isShareHash(hash: string) {
  return hash.startsWith(HASH_PREFIX);
}

/** The board in a shared link, or null if the link is damaged. */
export async function readShareHash(hash: string): Promise<PortableBoardDocumentV1 | null> {
  if (!isShareHash(hash)) return null;

  try {
    const packed = fromBase64Url(hash.slice(HASH_PREFIX.length));
    const json = new TextDecoder().decode(
      await pipe(packed, new DecompressionStream("deflate-raw") as GenericTransformStream),
    );
    const document = JSON.parse(json) as unknown;
    return isPortableBoardDocumentV1(document) ? document : null;
  } catch (error) {
    console.warn("Failed to read shared board", error);
    return null;
  }
}
