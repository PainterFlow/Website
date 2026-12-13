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
  const dialog = root.querySelector<HTMLDialogElement>("#attachment-dialog")!;
  const uploadStatus = root.querySelector<HTMLOutputElement>("#upload-status")!;
  const editorStatus = root.querySelector<HTMLOutputElement>("#editor-status")!;
  const fileName = root.querySelector<HTMLElement>("#file-name")!;
  const uploadButton = root.querySelector<HTMLButtonElement>("#submit-upload")!;
  const mentions = root.querySelector<HTMLElement>("#mentions")!;
  const mentionTemplate = root.querySelector<HTMLTemplateElement>("#mention-template")!;
  let uploading = false;
  const media: Attachment[] = JSON.parse(root.dataset.media!);
  const { slug, revision } = root.dataset;

  async function run(status: string, task: () => Promise<void>) {
    const focused = document.activeElement;
    root.inert = true;
    editorStatus.textContent = status;
    try {
      await task();
      editorStatus.textContent = "";
    } catch (error) {
      editorStatus.textContent = error instanceof Error ? error.message : "Request failed.";
    } finally {
      root.inert = false;
      if (focused instanceof HTMLElement) focused.focus();
    }
  }

  function showEditor() {
    body.hidden = false;
    preview.hidden = true;
    field("toggle").setAttribute("aria-pressed", "false");
  }

  field("toggle").onclick = () => {
    if (!preview.hidden) return showEditor();
    run("Rendering.", async () => {
      const result = await api({ action: "preview", body: body.value, media });
      preview.querySelector(".markdown-article")!.innerHTML = result.html;
      body.hidden = true;
      preview.hidden = false;
      field("toggle").setAttribute("aria-pressed", "true");
    });
  };

  function mention(file: Attachment) {
    const button = mentionTemplate.content.querySelector("button")!.cloneNode(true) as HTMLButtonElement;
    button.textContent = "@" + file.name;
    button.title = file.alt;
    button.onclick = () => {
      showEditor();
      const start = body.selectionStart;
      const space = start && !/\s/.test(body.value[start - 1]) ? " " : "";
      body.setRangeText(space + button.textContent + " ", start, body.selectionEnd, "end");
      body.focus();
    };
    mentions.append(button);
    mentions.hidden = false;
  }
  media.forEach(mention);
  field("attach").onclick = () => dialog.showModal();
  field("choose-file").onclick = () => picker.click();
  field("cancel-upload").onclick = () => dialog.close();
  dialog.addEventListener("cancel", event => {
    if (uploading) event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    upload.reset();
    fileName.textContent = "No file selected";
    uploadStatus.textContent = "";
    uploadButton.disabled = true;
  });
  picker.onchange = () => {
    const file = picker.files?.[0];
    fileName.textContent = file?.name || "No file selected";
    uploadButton.disabled = !file;
    uploadStatus.textContent = "";
    if (!file || field("name").value) return;
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^[^a-zA-Z0-9]+/, "").slice(0, 60) || "media";
    let name = base;
    for (let suffix = 2; media.some(item => item.name === name); suffix++) {
      name = base.slice(0, 63 - String(suffix).length) + "-" + suffix;
    }
    field("name").value = name;
  };

  upload.onsubmit = async event => {
    event.preventDefault();
    const file = picker.files?.[0];
    if (!file || uploading) return;
    const name = field("name").value;
    const alt = field("alt").value.trim();
    const controls = [...upload.querySelectorAll<HTMLInputElement | HTMLButtonElement>("button, input")];
    uploading = true;
    controls.forEach(control => { control.disabled = true; });
    uploadStatus.textContent = "Uploading...";
    try {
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
      dialog.close();
      showEditor();
      editorStatus.textContent = "Attachment added. Select @" + name + " to insert it.";
    } catch (error) {
      uploadStatus.textContent = error instanceof Error ? error.message : "Upload failed.";
    } finally {
      uploading = false;
      controls.forEach(control => { control.disabled = false; });
      uploadButton.disabled = !dialog.open || !picker.files?.length;
      if (dialog.open) uploadButton.focus();
    }
  };

  function save(privat: boolean) {
    const title = field("title").value.trim();
    if (!title) {
      field("title").focus();
      editorStatus.textContent = "Enter a title.";
      return;
    }
    run("Saving.", async () => {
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
