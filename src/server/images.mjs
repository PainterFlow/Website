import sharp from "sharp";
import { get, put, del } from "@vercel/blob";

export async function smallerWebp(bytes) {
  const image = sharp(bytes, { limitInputPixels: 40000000 });
  const info = await image.metadata();
  if ((info.pages ?? 1) > 1 || (info.format === "png" && bytes.includes(Buffer.from("acTL")))) return;
  const output = await image.autoOrient().webp({ quality: 85 }).toBuffer();
  if (output.length < bytes.length) return output;
}

export async function optimizeImage(sql, file, localUploads) {
  const source = file.poster || file.id;
  if (!file.poster && !["image/jpeg", "image/png", "image/gif"].includes(file.mime)) return;
  const input = localUploads ? localUploads.get(source) :
    (await get("posts/" + source, { access: "private" }))?.stream;
  if (!input) throw new Error("Missing image");
  const bytes = Buffer.from(await new Response(input).arrayBuffer());
  const output = await smallerWebp(bytes);
  const id = output ? crypto.randomUUID() : null;
  if (output) {
    if (localUploads) localUploads.set(id, new Blob([output], { type: "image/webp" }));
    else await put("posts/" + id, output, {
      access: "private", contentType: "image/webp", addRandomSuffix: false,
    });
  }
  const rows = await sql`UPDATE media_files SET webp = ${id}, webp_checked = true
    WHERE id = ${file.id} AND NOT webp_checked RETURNING id`;
  if (!rows.length && id) {
    if (localUploads) localUploads.delete(id);
    else await del("posts/" + id);
  }
  return output ? bytes.length - output.length : 0;
}
