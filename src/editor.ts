import { tagParts } from "./markdown/tags";
import { inBatches } from "./batches";
import { put } from "@vercel/blob/client";
import { renderBody, type Attachment, type MediaRegistry } from "./markdown/post-body";

async function api(data: object) {
  const response = await fetch("/api/posts", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Request failed. Your edits are still here.");
  return result;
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
  async function close() {
    if (!dialog.open || dialog.classList.contains("is-closing")) return;
    dialog.classList.add("is-closing");
    await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
    dialog.close();
    dialog.classList.remove("is-closing");
  }

  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    void close();
  });
  dialog.addEventListener("submit", event => {
    if (!(event.target instanceof HTMLFormElement) || event.target.method !== "dialog") return;
    event.preventDefault();
    void close();
  });
  return close;
}

export function initEditor(root: HTMLElement) {
  const field = (id: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLButtonElement>("#" + id)!;
  const picker = root.querySelector<HTMLInputElement>("#file")!;
  const body = root.querySelector<HTMLTextAreaElement>("#body")!;
  const resizeBody = autoGrow(body);
  for (const textarea of root.querySelectorAll<HTMLTextAreaElement>("#title, #summary, #body")) {
    const mirror = document.createElement("div");
    mirror.className = "tag-mirror";
    mirror.setAttribute("aria-hidden", "true");
    textarea.after(mirror);
    function highlight() {
      mirror.replaceChildren(...tagParts(textarea.value).map(({ text, href }) => {
        if (!href) return text;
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
  autoGrow(root.querySelector<HTMLTextAreaElement>("#summary")!);
  const preview = root.querySelector<HTMLElement>("#preview")!;
  const upload = root.querySelector<HTMLFormElement>("#upload")!;
  const dialog = root.querySelector<HTMLDialogElement>("#attachment-dialog")!;
  const closeAttachment = animatedClose(dialog);
  const uploadStatus = root.querySelector<HTMLOutputElement>("#upload-status")!;
  const editorStatus = root.querySelector<HTMLOutputElement>("#editor-status")!;
  const fileName = root.querySelector<HTMLElement>("#file-name")!;
  const uploadButton = root.querySelector<HTMLButtonElement>("#submit-upload")!;
  const mentions = root.querySelector<HTMLElement>("#mentions")!;
  const mentionTemplate = root.querySelector<HTMLTemplateElement>("#mention-template")!;
  const media: Attachment[] = JSON.parse(root.dataset.media!);
  const registry: MediaRegistry = JSON.parse(root.dataset.registry!);
  const queued: { attachment: Attachment; file: File; url: string; uploaded?: Attachment }[] = [];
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
    body.hidden = false;
    preview.hidden = true;
    preview.querySelector(".markdown-article")!.replaceChildren();
    resizeBody();
    field("toggle").setAttribute("aria-pressed", "false");
  }

  field("toggle").onclick = () => {
    if (!preview.hidden) return showEditor();
    const article = preview.querySelector(".markdown-article")!;
    const contents = document.createElement("template");
    contents.innerHTML = renderBody(body.value, [...media, ...queued.map(item => item.attachment)], registry);
    const localURLs = new Map(queued.map(item => ["/api/media/" + item.attachment.id, item.url]));
    for (const element of contents.content.querySelectorAll<HTMLImageElement | HTMLVideoElement>("img[src], video[src]")) {
      const url = localURLs.get(element.getAttribute("src")!);
      if (url) element.src = url;
    }
    article.replaceChildren(contents.content);
    body.hidden = true;
    preview.hidden = false;
    field("toggle").setAttribute("aria-pressed", "true");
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
      body.dispatchEvent(new Event("input"));
      body.focus();
    };
    const remove = button.cloneNode(false) as HTMLButtonElement;
    remove.textContent = "×";
    remove.title = "Remove @" + file.name;
    remove.setAttribute("aria-label", remove.title);
    remove.onclick = () => {
      if (!confirm("Remove @" + file.name + " on save? Mentions in the text will remain.")) return;
      const index = media.indexOf(file);
      if (index >= 0) media.splice(index, 1);
      else {
        const [item] = queued.splice(queued.findIndex(item => item.attachment === file), 1);
        URL.revokeObjectURL(item.url);
      }
      group.remove();
      mentions.hidden = !mentions.childElementCount;
      showEditor();
    };
    const group = document.createElement("span");
    group.append(button, remove);
    mentions.append(group);
    mentions.hidden = false;
  }
  const originalCount = media.length;
  media.forEach(mention);
  field("attach").onclick = () => dialog.showModal();
  field("choose-file").onclick = () => picker.click();
  field("cancel-upload").onclick = closeAttachment;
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
    if (!file || field("attachment-mention").value) return;
    const base = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^[^a-zA-Z0-9]+/, "").slice(0, 60) || "media";
    let name = base;
    for (let suffix = 2; (media.some(item => item.name === name) || queued.some(item => item.attachment.name === name)); suffix++) {
      name = base.slice(0, 63 - String(suffix).length) + "-" + suffix;
    }
    field("attachment-mention").value = name;
  };

  upload.onsubmit = event => {
    event.preventDefault();
    const file = picker.files?.[0];
    if (!file || dialog.classList.contains("is-closing")) return;
    const name = field("attachment-mention").value;
    const alt = field("alt").value.trim();
    if (!alt) { uploadStatus.textContent = "Enter alt text."; return; }
    if (media.some(item => item.name === name) || queued.some(item => item.attachment.name === name)) {
      uploadStatus.textContent = "Choose a unique name."; return;
    }
    if (media.length + queued.length >= 50) { uploadStatus.textContent = "A post can have up to 50 attachments."; return; }
    if (!picker.accept.split(",").includes(file.type)) { uploadStatus.textContent = "Choose a supported image or video."; return; }
    if (file.size > 100 * 1024 ** 2) { uploadStatus.textContent = "Choose a file under 100 MiB."; return; }

    const attachment = { id: crypto.randomUUID(), name, alt, mime: file.type };
    queued.push({ attachment, file, url: URL.createObjectURL(file) });
    mention(attachment);
    void closeAttachment();
    showEditor();
    editorStatus.textContent = "Attachment added. Select @" + name + " to insert it.";
  };

  const draftsDialog = root.querySelector<HTMLDialogElement>("#drafts-dialog")!;
  animatedClose(draftsDialog);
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
        const link = document.createElement("a");
        link.href = "/admin/posts/?edit=" + encodeURIComponent(post.slug);
        link.textContent = post.title;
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
  const original = [field("title").value, field("summary").value, body.value];
  let saved = false;
  window.addEventListener("beforeunload", event => {
    if (saved) return;
    if (media.length !== originalCount || queued.length || [field("title").value, field("summary").value, body.value]
      .some((value, index) => value !== original[index])) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

  async function uploadQueued() {
    await inBatches(queued, async item => {
      if (item.uploaded) return;
      const { id, token, local } = await api({ action: "upload", mime: item.file.type });
      if (import.meta.env.DEV && local) {
        const response = await fetch("/api/media/" + id, { method: "PUT", body: item.file });
        if (!response.ok) throw new Error("Local upload failed.");
      } else {
        await put("posts/" + id, item.file, { access: "private", token, contentType: item.file.type });
      }
      item.uploaded = { ...item.attachment, id };
    });
    return [...media, ...queued.map(item => item.uploaded!)];
  }

  const remove = root.querySelector<HTMLButtonElement>("#delete-post");
  if (remove) remove.onclick = () => {
    if (!confirm(`Permanently delete "${titleField.defaultValue}" and its attachments? This cannot be undone.`)) return;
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
    run(queued.length ? "Uploading attachments..." : "Saving...", async () => {
      const attachments = await uploadQueued();
      editorStatus.textContent = "Saving...";
      const result = await api({
        action: "save", slug, created, revision: revision ? Number(revision) : undefined,
        title, summary: field("summary").value, body: body.value, media: attachments, privat,
      });
      saved = true;
      location.replace("/posts/" + (privat ? "drafts/" : "") + result.slug + "/");
    });
  }
  field("draft").onclick = () => save(true);
  field("publish").onclick = () => save(false);
}
