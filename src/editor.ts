import { put } from "@vercel/blob/client";
import type { Attachment } from "./server/posts";

async function api(data: object) {
  const response = await fetch("/api/posts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Request failed. Your edits are still here.");
  return result;
}

export function initEditor(root: HTMLElement) {
  const field = (id: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("#" + id)!;
  const picker = root.querySelector<HTMLInputElement>("#file")!;
  const body = root.querySelector<HTMLTextAreaElement>("#body")!;
  const preview = root.querySelector<HTMLElement>("#preview")!;
  const upload = root.querySelector<HTMLFormElement>("#upload")!;
  const output = root.querySelector("output")!;
  const media: Attachment[] = JSON.parse(root.dataset.media!);
  const { slug, revision } = root.dataset;

  async function run(status: string, task: () => Promise<void>) {
    root.inert = true;
    output.textContent = status;
    try {
      await task();
      output.textContent = "";
    } catch (error) {
      output.textContent = error instanceof Error ? error.message : "Request failed.";
    } finally {
      root.inert = false;
    }
  }

  function showEditor() {
    body.hidden = false;
    preview.hidden = true;
    field("toggle").textContent = "Preview";
    field("toggle").setAttribute("aria-pressed", "false");
  }

  field("toggle").onclick = () => {
    if (!preview.hidden) return showEditor();
    run("Rendering…", async () => {
      const result = await api({ action: "preview", body: body.value, media });
      preview.querySelector(".markdown-article")!.innerHTML = result.html;
      body.hidden = true;
      preview.hidden = false;
      field("toggle").textContent = "Edit";
      field("toggle").setAttribute("aria-pressed", "true");
    });
  };

  function mention(file: Attachment) {
    const button = document.createElement("button");
    button.textContent = "@" + file.name;
    button.title = file.alt;
    button.onclick = () => {
      showEditor();
      const start = body.selectionStart;
      const space = start && !/\s/.test(body.value[start - 1]) ? " " : "";
      body.setRangeText(space + button.textContent + " ", start, body.selectionEnd, "end");
      body.focus();
    };
    root.querySelector("#mentions")!.append(button);
  }
  media.forEach(mention);
  field("attach").onclick = () => { upload.hidden = !upload.hidden; };
  upload.onsubmit = event => {
    event.preventDefault();
    run("Uploading…", async () => {
      const file = picker.files![0];
      const name = field("name").value;
      const alt = field("alt").value.trim();
      if (!alt) throw new Error("Enter alt text.");
      if (media.some(item => item.name === name)) throw new Error("Choose a unique name.");
      if (file.size > 100 * 1024 ** 2) throw new Error("Choose a file under 100 MiB.");
      const { id, token, local } = await api({ action: "upload", mime: file.type });
      if (import.meta.env.DEV && local) {
        const response = await fetch("/api/media/" + id, { method: "PUT", body: file });
        if (!response.ok) throw new Error("Local upload failed.");
      } else {
        await put("posts/" + id, file, { access: "private", token, contentType: file.type });
      }
      const attachment = { id, name, alt, mime: file.type };
      media.push(attachment);
      mention(attachment);
      upload.reset();
      upload.hidden = true;
      showEditor();
    });
  };

  function save(privat: boolean) {
    const title = field("title").value.trim();
    if (!title) {
      field("title").focus();
      output.textContent = "Enter a title.";
      return;
    }
    if (!upload.hidden && picker.files?.length) {
      output.textContent = "Upload your selected file first.";
      return;
    }
    run("Saving…", async () => {
      const result = await api({
        action: "save", slug, revision: revision ? Number(revision) : undefined,
        title, summary: field("summary").value, body: body.value, media, privat,
      });
      location.assign("/posts/" + (privat ? "drafts/" : "") + result.slug + "/");
    });
  }
  field("draft").onclick = () => save(true);
  field("publish").onclick = () => save(false);
}
