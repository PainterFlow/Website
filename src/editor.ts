import { isLongPost, trimBody } from "./markdown/post-length";
import { displayText, tagParts } from "./markdown/tags.mjs";
import { put } from "@vercel/blob/client";
import type { Attachment } from "./markdown/post-body";

async function api(data: object) {
  const response = await fetch("/api/posts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Request failed. Your edits are still here.");
  return result;
}

const inlineTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "video/mp4", "video/webm"]);

export async function prepareUpload(file: File) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return file;
  let worker: Worker | undefined;
  try {
    worker = new Worker(new URL("./compress-image.worker.ts", import.meta.url), { type: "module" });
    const encoder = worker;
    return await new Promise<File>(resolve => {
      const timeout = window.setTimeout(() => resolve(file), 15000);
      function finish(result?: File) {
        clearTimeout(timeout);
        resolve(result && result.size < file.size ? result : file);
      }
      encoder.onmessage = event => finish(event.data);
      encoder.onerror = () => finish();
      encoder.postMessage(file);
    });
  } catch {
    return file;
  } finally {
    worker?.terminate();
  }
}

async function sendFile(file: Blob, mime: string) {
  const { id, token, local } = await api({ action: "upload", mime, size: file.size });
  if (import.meta.env.DEV && local) {
    const response = await fetch("/api/media/" + id, { method: "PUT", headers: { "Content-Type": mime }, body: file });
    if (!response.ok) throw new Error("Local upload failed.");
  } else {
    await put("posts/" + id, file, { access: "private", token, contentType: mime });
  }
  return id;
}

async function videoCover(file: File) {
  const video = document.createElement("video");
  video.muted = true;
  video.src = URL.createObjectURL(file);
  try {
    return await new Promise<Blob | null>(resolve => {
      const timer = setTimeout(() => resolve(null), 8000);
      video.onerror = () => { clearTimeout(timer); resolve(null); };
      video.onloadeddata = () => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(blob => { clearTimeout(timer); resolve(blob); }, "image/jpeg", .78);
      };
    });
  } finally {
    URL.revokeObjectURL(video.src);
    video.removeAttribute("src");
    video.load();
  }
}

function autoGrow(field: HTMLTextAreaElement) {
  if (CSS.supports("field-sizing", "content")) return () => {};
  const resize = () => {
    if (field.hidden) return;
    field.style.height = "auto";
    field.style.height = field.scrollHeight + "px";
  };
  field.addEventListener("input", resize);
  let width = 0;
  new ResizeObserver(([entry]) => {
    const nextWidth = entry.contentRect.width;
    if (nextWidth === width) return;
    width = nextWidth;
    resize();
  }).observe(field);
  void document.fonts.ready.then(resize);
  resize();
  return resize;
}

function animatedClose(dialog: HTMLDialogElement) {
  async function close(value = "") {
    if (!dialog.open || dialog.classList.contains("is-closing")) return;
    dialog.classList.add("is-closing");
    await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
    dialog.close(value);
    dialog.scrollTop = 0;
    dialog.classList.remove("is-closing");
  }

  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    if (event.target === dialog && !dialog.inert) void close();
  });
  dialog.addEventListener("submit", event => {
    if (!(event.target instanceof HTMLFormElement) || event.target.method !== "dialog" || event.target.closest("dialog") !== dialog) return;
    event.preventDefault();
    void close(event.submitter instanceof HTMLButtonElement ? event.submitter.value : "");
  });
  return close;
}

export function initEditor(root: HTMLElement) {
  const composer = root.closest("dialog");
  if (composer) animatedClose(composer);
  const field = (id: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("#" + id)!;
  const picker = root.querySelector<HTMLInputElement>("#file")!;
  const body = root.querySelector<HTMLTextAreaElement>("#body")!;
  const resizeBody = autoGrow(body);
  const summaryNote = root.querySelector<HTMLElement>(".summary-note")!;
  function updateSummaryNote() {
    summaryNote.hidden = !isLongPost(trimBody(body.value));
  }
  body.addEventListener("input", updateSummaryNote);
  updateSummaryNote();
  for (const textarea of root.querySelectorAll<HTMLTextAreaElement>("#title, #summary, #body")) {
    const mirror = document.createElement("div");
    mirror.className = "tag-mirror";
    mirror.setAttribute("aria-hidden", "true");
    textarea.after(mirror);
    function highlight() {
      mirror.replaceChildren(...tagParts(textarea.value, "editor").map(({ text, href, username }) => {
        if (!href && !username) return text;
        const span = document.createElement("span");
        span.textContent = text;
        return span;
      }));
    }
    textarea.addEventListener("input", highlight);
    highlight();
  }
  const titleField = root.querySelector<HTMLTextAreaElement>("#title")!;
  autoGrow(titleField);
  const summary = root.querySelector<HTMLTextAreaElement>("#summary")!;
  const resizeSummary = autoGrow(summary);
  const summaryPreview = root.querySelector<HTMLElement>("#summary-preview")!;
  const summaryArticle = summaryPreview.querySelector(".markdown-article")!;
  const preview = root.querySelector<HTMLElement>("#preview")!;
  const upload = root.querySelector<HTMLFormElement>("#upload")!;
  const dialog = root.querySelector<HTMLDialogElement>("#attachment-dialog")!;
  const closeAttachment = animatedClose(dialog);
  const confirmation = root.querySelector<HTMLDialogElement>("#confirm-dialog")!;
  animatedClose(confirmation);
  function confirmChange(message: string, action: string) {
    root.querySelector("#confirm-message")!.textContent = message;
    field("confirm-action").textContent = action;
    return new Promise<boolean>(resolve => {
      confirmation.addEventListener("close", () => resolve(confirmation.returnValue === "accept"), { once: true });
      // Closing without a choice keeps the last value, which could be an old "accept".
      confirmation.returnValue = "";
      confirmation.showModal();
    });
  }
  const uploadStatus = root.querySelector<HTMLOutputElement>("#upload-status")!;
  const editorStatus = root.querySelector<HTMLOutputElement>("#editor-status")!;
  const alignment = root.querySelector<HTMLElement>("#alignment")!;
  const choices = alignment.querySelectorAll<HTMLButtonElement>("button[value]");
  const article = preview.querySelector<HTMLElement>(".markdown-article")!;
  function setAlignment(value: string) {
    root.dataset.alignment = value;
    article.dataset.alignment = value;
    body.style.textAlign = value;
    body.parentElement!.style.textAlign = value;
    for (const choice of choices) {
      const active = choice.value === value;
      choice.setAttribute("aria-pressed", String(active));
      if (active) {
        const path = choice.querySelector("path")!.getAttribute("d")!;
        alignment.querySelector("button path")!.setAttribute("d", path);
      }
    }
  }
  setAlignment(root.dataset.alignment ?? "left");
  for (const choice of choices) {
    choice.onclick = () => {
      setAlignment(choice.value);
      body.focus();
    };
  }
  const fileName = root.querySelector<HTMLElement>("#file-name")!;
  const uploadButton = root.querySelector<HTMLButtonElement>("#submit-upload")!;
  let media: Attachment[] = [];
  const { slug, revision, created } = root.dataset;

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
    summary.hidden = false;
    summaryPreview.hidden = true;
    summaryArticle.replaceChildren();
    resizeSummary();
    alignment.hidden = false;
    body.hidden = false;
    preview.hidden = true;
    article.replaceChildren();
    resizeBody();
    field("toggle").setAttribute("aria-pressed", "false");
  }

  field("toggle").onclick = async () => {
    if (!preview.hidden) return showEditor();
    const contents = document.createElement("template");
    try {
      const source = body.value;
      const summarySource = summary.value;
      const result = await api({ action: "preview", slug, body: source, summary: summarySource });
      if (body.value !== source || summary.value !== summarySource) return;
      summaryArticle.innerHTML = result.summary;
      summary.hidden = true;
      summaryPreview.hidden = !result.summary;
      editorStatus.textContent = "";
      contents.innerHTML = result.html;
    } catch (error) {
      editorStatus.textContent = (error as Error).message;
      return;
    }
    article.replaceChildren(contents.content);
    alignment.hidden = true;
    body.hidden = true;
    preview.hidden = false;
    field("toggle").setAttribute("aria-pressed", "true");
  };

  const library = root.querySelector<HTMLElement>("#library")!;
  const files = root.querySelector<HTMLElement>("#files")!;
  const template = root.querySelector<HTMLTemplateElement>("#file-template")!;
  const filter = field("filter-files");
  let editing: Attachment | undefined;
  const moreFiles = root.querySelector<HTMLButtonElement>("#more-files")!;
  let requestId = 0;
  async function loadLibrary(append = false) {
    const current = ++requestId;
    moreFiles.hidden = true;
    if (append) uploadStatus.textContent = "";
    else files.textContent = "Loading files...";
    try {
      const params = new URLSearchParams({ q: filter.value, offset: String(append ? media.length : 0) });
      const response = await fetch("/api/library?" + params);
      if (response.status === 503) throw new Error("Apply database migration 004 before uploading files.");
      if (!response.ok) throw new Error("Could not load attachments. Check your session and try again.");
      const page = await response.json();
      if (current !== requestId) return;
      media = append ? [...media, ...page.files] : page.files;
      renderFiles();
      moreFiles.hidden = !page.more;
    } catch (error) {
      if (current !== requestId) return;
      if (append) {
        uploadStatus.textContent = (error as Error).message;
        moreFiles.hidden = false;
      } else files.textContent = (error as Error).message;
    }
  }

  function insert(name: string) {
    showEditor();
    const start = body.selectionStart;
    const space = start && !/\s/.test(body.value[start - 1]) ? " " : "";
    body.setRangeText(space + "@" + name + " ", start, body.selectionEnd, "end");
    body.dispatchEvent(new Event("input"));
    void closeAttachment().then(() => body.focus());
  }

  function showLibrary() {
    dialog.scrollTop = 0;
    editing = undefined;
    upload.reset();
    prepared = undefined;
    upload.hidden = true;
    library.hidden = false;
    uploadStatus.textContent = "";
    void loadLibrary();
  }

  function details(name: string, alt: string, label: string) {
    dialog.scrollTop = 0;
    library.hidden = true;
    upload.hidden = false;
    field("attachment-mention").value = name;
    field("alt").value = alt;
    fileName.textContent = label;
    uploadStatus.textContent = "";
    uploadButton.textContent = editing ? "Save changes" : "Upload and insert";
    field("attachment-mention").focus();
  }

  async function manage(task: () => Promise<void>) {
    if (dialog.inert || dialog.classList.contains("is-closing")) return;
    dialog.inert = true;
    uploadStatus.textContent = "";
    try {
      await task();
    } catch (error) {
      uploadStatus.textContent = (error as Error).message;
    } finally {
      dialog.inert = false;
    }
  }

  function renderFiles() {
    const rows = document.createDocumentFragment();
    for (const item of media) {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      const handle = "@" + item.name;
      row.querySelector("strong")!.textContent = handle;
      row.querySelector("small")!.textContent = item.alt;
      const button = (name: string) => row.querySelector<HTMLButtonElement>("." + name + "-file")!;
      button("insert").title = "Insert " + handle;
      button("insert").onclick = () => insert(item.name);
      button("copy").onclick = () => manage(async () => {
        await navigator.clipboard.writeText(handle);
        button("copy").textContent = "Copied";
      });
      button("edit").onclick = () => {
        editing = item;
        details(item.name, item.alt, "Changes apply across posts. Existing mentions keep their old handles.");
      };
      button("delete").onclick = async () => {
        if (!await confirmChange("Delete " + handle + " from the shared library?", "Delete file")) return;
        void manage(async () => {
          await api({ action: "deleteFile", id: item.id });
          media = media.filter(file => file !== item);
          renderFiles();
        });
      };
      rows.append(row);
    }
    files.replaceChildren(rows.childElementCount ? rows : filter.value ? "No matching files." : "No files yet.");
  }
  let searchTimer: number;
  filter.oninput = () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(loadLibrary, 200);
  };
  moreFiles.onclick = () => loadLibrary(true);
  field("attach").onclick = () => {
    filter.value = "";
    showLibrary();
    dialog.showModal();
  };
  field("choose-file").onclick = () => picker.click();
  field("cancel-upload").onclick = showLibrary;
  let prepared: File | undefined;
  let uploadedId: string | undefined;
  let uploadedPoster: string | undefined;
  picker.onchange = () => {
    prepared = undefined;
    uploadedId = uploadedPoster = undefined;
    const file = picker.files?.[0];
    if (!file) return;
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^[^a-zA-Z0-9]+/, "").slice(0, 56) || "file";
    let name = base;
    for (let i = 2; media.some(item => item.name === name); i++)
      name = base + "-" + i;
    details(name, inlineTypes.has(file.type) ? "" : file.name, file.name);
  };
  upload.onsubmit = event => {
    event.preventDefault();
    const name = field("attachment-mention").value;
    const alt = field("alt").value.trim();
    if (!alt) { uploadStatus.textContent = "Enter a description."; return; }
    if (media.some(item => item.id !== editing?.id && item.name === name)) {
      uploadStatus.textContent = "Choose a unique handle."; return;
    }
    void manage(async () => {
      if (editing) {
        await api({ action: "editFile", id: editing.id, name, alt });
        if (editing.name !== name) {
          const previous = new RegExp("(?<![\\p{L}\\p{N}_.@/+-])@" + editing.name + "(?![\\p{L}\\p{N}_-])", "gu");
          if (previous.test(body.value) && await confirmChange("Update @" + editing.name + " in this editor, including code examples?", "Update mentions")) {
            body.value = body.value.replace(previous, "@" + name);
            body.dispatchEvent(new Event("input"));
          }
        }
        showEditor();
        showLibrary();
        return;
      }
      const file = picker.files?.[0];
      if (!file?.size || file.size > 100 * 1024 ** 2) throw new Error("Choose a file up to 100 MiB.");
      if (!prepared) {
        if (file.type.startsWith("image/")) uploadStatus.textContent = "Optimizing image...";
        prepared = await prepareUpload(file);
      }
      const payload = prepared;
      uploadStatus.textContent = "Uploading...";
      const mime = inlineTypes.has(payload.type) ? payload.type : "application/octet-stream";
      // A handle conflict or a failed verification should not upload the same bytes twice.
      uploadedId ??= await sendFile(payload, mime);
      if (mime.startsWith("video/") && !uploadedPoster) {
        const cover = await videoCover(file);
        if (cover) uploadedPoster = await sendFile(cover, "image/jpeg");
      }
      uploadStatus.textContent = "Verifying upload...";
      await api({ action: "register", id: uploadedId, name, mime, alt, filename: payload.name, poster: uploadedPoster });
      prepared = undefined;
      upload.reset();
      insert(name);
    });
  };

  const draftsDialog = root.querySelector<HTMLDialogElement>("#drafts-dialog")!;
  animatedClose(draftsDialog);
  const draftTemplate = draftsDialog.querySelector<HTMLTemplateElement>("#draft-template")!;
  const list = draftsDialog.querySelector("nav")!;
  const more = draftsDialog.querySelector<HTMLButtonElement>("#more-posts")!;
  async function loadPosts() {
    more.disabled = true;
    const offset = list.querySelectorAll("a").length;
    if (!offset) list.textContent = "Loading posts...";
    try {
      const response = await fetch("/api/editor-posts?offset=" + offset);
      if (!response.ok) throw new Error();
      const page = await response.json();
      if (!offset) list.textContent = page.posts[0]?.privat ? "" : "No drafts yet.";
      for (const post of page.posts) {
        if (!post.privat && !list.querySelector("h3")) {
          const heading = document.createElement("h3");
          heading.textContent = "Published posts";
          list.append(heading);
        }
        const link = draftTemplate.content.querySelector("a")!.cloneNode(true) as HTMLAnchorElement;
        link.href = "/admin/posts/?edit=" + encodeURIComponent(post.slug);
        link.textContent = displayText(post.title);
        if (post.slug === slug) link.setAttribute("aria-current", "page");
        list.append(link);
      }
      more.hidden = !page.more;
      more.textContent = "Load more";
    } catch {
      if (!offset) list.textContent = "Could not load posts.";
      more.hidden = false;
      more.textContent = "Retry";
    } finally {
      more.disabled = false;
    }
  }
  more.onclick = loadPosts;
  field("open-drafts").onclick = () => {
    draftsDialog.showModal();
    if (!more.disabled && !list.childNodes.length) void loadPosts();
  };
  const original = [field("title").value, field("summary").value, body.value, root.dataset.alignment];
  let saved = false;
  window.addEventListener("beforeunload", event => {
    if (saved) return;
    if ([field("title").value, field("summary").value, body.value, root.dataset.alignment]
      .some((value, index) => value !== original[index])) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

  const remove = root.querySelector<HTMLButtonElement>("#delete-post");
  if (remove) remove.onclick = async () => {
    if (!await confirmChange(`Permanently delete "${displayText(titleField.defaultValue)}"? This cannot be undone.`, "Delete post")) return;
    run("Deleting...", async () => {
      await api({ action: "delete", slug, created, revision: Number(revision) });
      saved = true;
      location.replace("/admin/posts/");
    });
  };

  function save(privat: boolean) {
    const title = field("title").value.replace(/\r?\n/g, " ").trim();
    if (!title) {
      field("title").focus();
      editorStatus.textContent = "Enter a title.";
      return;
    }
    run("Saving...", async () => {
      const result = await api({
        action: "save", slug, created, revision: revision ? Number(revision) : undefined,
        title, summary: field("summary").value, body: body.value, alignment: root.dataset.alignment, privat,
      });
      saved = true;
      location.replace("/posts/" + (privat ? "drafts/" : "") + result.slug + "/");
    });
  }
  field("draft").onclick = () => save(true);
  field("publish").onclick = () => save(false);
}
