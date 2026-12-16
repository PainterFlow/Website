import { fileTypeFromBuffer } from "file-type";
import { get } from "@vercel/blob";
import { z } from "astro/zod";
import { localEditor } from "./db";

export const mime = z.enum(["image/jpeg","image/png","image/webp","image/gif","image/avif","video/mp4","video/webm","application/octet-stream"]);
export const localUploads = localEditor ? new Map<string, Blob>() : undefined;

export async function validUpload(id: string, type: string) {
  const size = 8192;
  let bytes: ArrayBuffer;
  if (localUploads) {
    const file = localUploads.get(id);
    if (!file || file.type !== type) return false;
    if (type === "application/octet-stream") return true;
    bytes = await file.slice(0, size).arrayBuffer();
  } else {
    const file = await get("posts/" + id, {
      access: "private", useCache: false, abortSignal: AbortSignal.timeout(15000), headers: { Range: "bytes=0-8191" },
    });
    if (!file?.stream) return false;
    if (file.blob.contentType !== type || type === "application/octet-stream") {
      await file.stream.cancel();
      return file.blob.contentType === type;
    }
    // Some stores ignore Range. Stop reading once we have the signature.
    const reader = file.stream.getReader();
    const prefix = new Uint8Array(size);
    let offset = 0;
    try {
      while (offset < size) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = value.subarray(0, size - offset);
        prefix.set(chunk, offset);
        offset += chunk.length;
      }
    } finally {
      await reader.cancel();
    }
    bytes = prefix.buffer.slice(0, offset);
  }
  const detected = await fileTypeFromBuffer(bytes).catch(() => undefined);
  return detected?.mime === type;
}
