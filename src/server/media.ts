import { z } from "astro/zod";
import { localEditor } from "./db";

export const mime = z.enum(["image/jpeg","image/png","image/webp","image/gif","image/avif","video/mp4","video/webm"]);
export const localUploads = localEditor ? new Map<string, Blob>() : undefined;
