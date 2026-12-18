const icons = {
  play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  volume: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a3.5 3.5 0 0 0-2-3.15v6.3a3.5 3.5 0 0 0 2-3.15zm-2-7.3v2.1a5.5 5.5 0 0 1 0 10.4v2.1a7.5 7.5 0 0 0 0-14.6z"/></svg>',
  muted: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm14.6 3 2.1-2.1-1.4-1.4-2.1 2.1-2.1-2.1-1.4 1.4 2.1 2.1-2.1 2.1 1.4 1.4 2.1-2.1 2.1 2.1 1.4-1.4-2.1-2.1z"/></svg>',
  fullscreen: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  exitFullscreen: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  pictureInPicture: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><rect x="11" y="11" width="7" height="5" rx="1" fill="currentColor" stroke="none"/></svg>',
};

const players = new Set<{ wrapper: HTMLElement; updateFullscreen: () => void }>();
let started = false;

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds)) return "--:--";
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const rest = total % 60;
  return `${hours ? hours + ":" + String(minutes).padStart(2, "0") : minutes}:${String(rest).padStart(2, "0")}`;
}

function button(className: string, label: string, icon: string) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = "video-button " + className;
  control.setAttribute("aria-label", label);
  control.innerHTML = icon;
  return control;
}

function range(className: string, label: string) {
  const input = document.createElement("input");
  input.type = "range";
  input.className = className;
  input.setAttribute("aria-label", label);
  return input;
}

function enhance(video: HTMLVideoElement) {
  if (!video.controls || video.closest(".video-player")) return;
  const block = getComputedStyle(video).display === "block";
  const wrapper = document.createElement("span");
  wrapper.className = "video-player" + (block ? " video-player-block" : "");
  wrapper.tabIndex = 0;
  wrapper.setAttribute("role", "group");
  wrapper.setAttribute("aria-label", video.getAttribute("aria-label") || "Video player");

  const controls = document.createElement("span");
  controls.className = "video-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Video controls");
  const seek = range("video-seek", "Seek");
  seek.step = "0.01";
  seek.value = "0";

  const row = document.createElement("span");
  row.className = "video-control-row";
  const play = button("video-play", "Play", icons.play);
  const time = document.createElement("span");
  time.className = "video-time";
  time.textContent = "0:00 / --:--";
  const mute = button("video-mute", "Mute", icons.volume);
  const volume = range("video-volume", "Volume");
  volume.min = "0";
  volume.max = "1";
  volume.step = "0.01";
  volume.value = String(video.volume);
  const spacer = document.createElement("span");
  spacer.className = "video-control-space";
  const fullscreen = button("video-fullscreen", "Enter fullscreen", icons.fullscreen);
  row.append(play, time, mute, volume, spacer);

  let pictureInPicture: HTMLButtonElement | undefined;
  if ("pictureInPictureEnabled" in document && document.pictureInPictureEnabled) {
    pictureInPicture = button("video-picture-in-picture", "Picture in picture", icons.pictureInPicture);
    row.append(pictureInPicture);
  }
  if (!document.fullscreenEnabled) fullscreen.hidden = true;
  row.append(fullscreen);
  controls.append(seek, row);

  video.before(wrapper);
  wrapper.append(video, controls);
  video.controls = false;
  video.removeAttribute("controls");

  let hideTimer = 0;
  const togglePlay = () => {
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  };
  const updatePlayback = () => {
    play.innerHTML = video.paused ? icons.play : icons.pause;
    play.setAttribute("aria-label", video.paused ? "Play" : "Pause");
    wrapper.classList.toggle("is-playing", !video.paused);
  };
  const updateTime = () => {
    if (Number.isFinite(video.duration)) {
      seek.max = String(video.duration);
      if (document.activeElement !== seek) seek.value = String(video.currentTime);
    }
    time.textContent = formatTime(video.currentTime) + " / " + formatTime(video.duration);
  };
  const updateVolume = () => {
    const muted = video.muted || video.volume === 0;
    mute.innerHTML = muted ? icons.muted : icons.volume;
    mute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
    volume.value = String(video.volume);
  };
  const updateFullscreen = () => {
    const active = document.fullscreenElement === wrapper;
    fullscreen.innerHTML = active ? icons.exitFullscreen : icons.fullscreen;
    fullscreen.setAttribute("aria-label", active ? "Exit fullscreen" : "Enter fullscreen");
  };
  const showControls = () => {
    wrapper.classList.remove("hide-controls");
    clearTimeout(hideTimer);
    if (!video.paused && !video.ended) {
      hideTimer = window.setTimeout(() => {
        if (!controls.matches(":focus-within")) wrapper.classList.add("hide-controls");
      }, 1800);
    }
  };

  play.addEventListener("click", togglePlay);
  video.addEventListener("click", togglePlay);
  video.addEventListener("dblclick", () => void toggleFullscreen());
  seek.addEventListener("input", () => {
    if (!Number.isFinite(video.duration)) return;
    video.currentTime = Number(seek.value);
    updateTime();
  });
  mute.addEventListener("click", () => {
    video.muted = !video.muted;
  });
  volume.addEventListener("input", () => {
    video.volume = Number(volume.value);
    video.muted = video.volume === 0;
  });

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await wrapper.requestFullscreen();
    } catch {}
  }

  fullscreen.addEventListener("click", () => void toggleFullscreen());
  pictureInPicture?.addEventListener("click", () => {
    if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => {});
    else void video.requestPictureInPicture().catch(() => {});
  });

  wrapper.addEventListener("pointermove", showControls);
  wrapper.addEventListener("pointerdown", showControls);
  controls.addEventListener("focusin", showControls);
  video.addEventListener("play", () => {
    updatePlayback();
    showControls();
  });
  video.addEventListener("pause", () => {
    updatePlayback();
    showControls();
  });
  video.addEventListener("ended", updatePlayback);
  video.addEventListener("timeupdate", updateTime);
  video.addEventListener("durationchange", updateTime);
  video.addEventListener("loadedmetadata", updateTime);
  video.addEventListener("volumechange", updateVolume);
  wrapper.addEventListener("keydown", event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLButtonElement) return;
    const key = event.key.toLowerCase();
    if (key === " " || key === "k") {
      event.preventDefault();
      togglePlay();
    } else if (key === "arrowleft" || key === "arrowright") {
      event.preventDefault();
      video.currentTime += key === "arrowleft" ? -5 : 5;
    } else if (key === "arrowup" || key === "arrowdown") {
      event.preventDefault();
      video.volume = Math.min(1, Math.max(0, video.volume + (key === "arrowup" ? 0.05 : -0.05)));
      video.muted = video.volume === 0;
    } else if (key === "m") {
      video.muted = !video.muted;
    } else if (key === "f") {
      event.preventDefault();
      void toggleFullscreen();
    }
  });

  players.add({ wrapper, updateFullscreen });
  updatePlayback();
  updateTime();
  updateVolume();
  updateFullscreen();
}

const manualPause = new WeakSet<HTMLVideoElement>();
const loops = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const video = entry.target as HTMLVideoElement;
    if (!entry.isIntersecting) video.pause();
    else if (!manualPause.has(video)) void video.play().catch(() => {});
  }
});

function setupLoop(video: HTMLVideoElement) {
  if (video.dataset.ready) return;
  video.dataset.ready = "true";
  video.muted = true;
  video.autoplay = false; // Let the observer manage playback while on screen.
  const toggle = () => {
    if (video.paused) {
      manualPause.delete(video);
      void video.play().catch(() => {});
    } else {
      manualPause.add(video);
      video.pause();
    }
  };
  video.addEventListener("click", toggle);
  video.addEventListener("keydown", event => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!event.repeat) toggle();
  });
  video.addEventListener("play", () => video.setAttribute("aria-pressed", "true"));
  video.addEventListener("pause", () => video.setAttribute("aria-pressed", "false"));
  loops.observe(video);
}

function scan(root: ParentNode) {
  if (root instanceof HTMLVideoElement && root.matches(".loop-video")) setupLoop(root);
  else if (root instanceof HTMLVideoElement && root.controls) enhance(root);
  for (const video of root.querySelectorAll<HTMLVideoElement>("video.loop-video")) setupLoop(video);
  for (const video of root.querySelectorAll<HTMLVideoElement>("video[controls]")) enhance(video);
}

export function startVideoControls() {
  if (started) return;
  started = true;
  scan(document);
  document.addEventListener("fullscreenchange", () => {
    for (const player of players) player.updateFullscreen();
  });
  new MutationObserver(records => {
    for (const player of players) {
      if (!player.wrapper.isConnected) players.delete(player);
    }
    for (const record of records) {
      if (record.target instanceof HTMLVideoElement && record.target.controls) enhance(record.target);
      for (const node of record.removedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches("video.loop-video")) loops.unobserve(node);
        for (const video of node.querySelectorAll("video.loop-video")) loops.unobserve(video);
      }
      for (const node of record.addedNodes) {
        if (node instanceof HTMLElement || node instanceof DocumentFragment) scan(node);
      }
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["controls"] });
}
