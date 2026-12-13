import { EXPORT_EDGE, PROOF_EDGE, fit, makePrint, paint, sampleImage, vectorFile } from "./press.mjs";

const byId = (id) => document.getElementById(id);
const form = byId("settings");
const fileInput = byId("file-input");
const sheet = byId("sheet");
const stage = byId("stage");
const printCanvas = byId("print");
const original = byId("original");
const compare = byId("split");
const exportButton = byId("export-button");
const status = byId("status");
const error = byId("error");
const preview = byId("empty-proof");
const maxFileSize = 32 * 1024 * 1024;
const maxPixels = 64_000_000;
const filePattern = /\.(?:avif|gif|jpe?g|png|webp)$/i;
const fileTypes = new Set(["image/avif", "image/gif", "image/jpeg", "image/png", "image/webp"]);

let source;
let print;
let renderKey;
let previewKey;
let frame;
let loadRequest = 0;
let loading = false;
let exporting = false;

function selected(name) {
  return form.querySelector(`[name="${name}"]:checked`);
}

function settings() {
  return {
    screen: selected("screen").value,
    spacing: byId("spacing").valueAsNumber,
    contrast: byId("contrast").valueAsNumber,
    ink: selected("ink").value,
    paper: byId("paper").value,
  };
}

function syncSettings() {
  const options = settings();
  const contrast = options.contrast > 0 ? `+${options.contrast}` : String(options.contrast);
  byId("spacing-value").value = `${options.spacing} px`;
  byId("contrast-value").value = contrast;
  byId("spacing").setAttribute("aria-valuetext", `${options.spacing} pixels`);
  byId("contrast").setAttribute("aria-valuetext", contrast);
  byId("ink-name").value = selected("ink").dataset.label;
  byId("export-detail").textContent = byId("format").value === "png"
    ? "PNG · 3000 px long edge"
    : "SVG · editable vector shapes";
  return options;
}

function render() {
  const options = syncSettings();
  if (!source) return options;

  const nextKey = [options.screen, options.spacing, options.contrast].join(":");
  if (nextKey !== renderKey) {
    print = makePrint(source.sample, source.width, source.height, options);
    renderKey = nextKey;
  }
  const nextPreview = [nextKey, options.ink, options.paper].join(":");
  if (nextPreview !== previewKey) {
    paint(printCanvas, print, options, PROOF_EDGE);
    sheet.toggleAttribute("data-transparent", options.paper === "transparent");
    sheet.style.setProperty("--paper", options.paper);
    previewKey = nextPreview;
  }
  return options;
}

function queueRender() {
  if (frame !== undefined) return;
  frame = requestAnimationFrame(() => {
    frame = undefined;
    render();
  });
}

function updateExport() {
  exportButton.disabled = !source || loading || exporting;
}

function message(text = "") {
  error.textContent = text;
  error.hidden = !text;
}

function setView(view) {
  document.querySelector(`[name="view"][value="${view}"]`).checked = true;
  stage.dataset.view = view;
  byId("compare-ui").hidden = view !== "compare" || !source;
  original.setAttribute("aria-hidden", String(view === "print"));
  printCanvas.setAttribute("aria-hidden", String(view === "original"));
}

function updateSplit() {
  byId("artwork").style.setProperty("--split", `${compare.value}%`);
  compare.setAttribute("aria-valuetext", `${compare.value}% original`);
  compare.parentElement.querySelector(".compare-original").hidden = compare.valueAsNumber < 24;
  compare.parentElement.querySelector(".compare-print").hidden = compare.valueAsNumber > 76;
}

async function openSource(url, name, isSample = false) {
  const request = ++loadRequest;
  loading = true;
  updateExport();
  message();
  if (!source) preview.textContent = "Preparing the proof…";

  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (request !== loadRequest) return;

    const { naturalWidth, naturalHeight } = image;
    if (naturalWidth * naturalHeight > maxPixels) {
      throw new RangeError("This image is larger than 64 megapixels. Choose a smaller copy.");
    }

    const size = fit(naturalWidth, naturalHeight, PROOF_EDGE);
    const work = document.createElement("canvas");
    work.width = size.width;
    work.height = size.height;
    const context = work.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, size.width, size.height);
    const sample = sampleImage(context.getImageData(0, 0, size.width, size.height));

    original.width = size.width;
    original.height = size.height;
    original.getContext("2d").drawImage(work, 0, 0);
    source = { ...size, sample, name };
    renderKey = undefined;
    previewKey = undefined;
    sheet.style.setProperty("--ratio", size.width / size.height);
    byId("source-name").textContent = name;
    byId("source-name").title = name;
    byId("source-size").textContent = `${naturalWidth} × ${naturalHeight} px`;
    byId("source-credit").hidden = !isSample;
    byId("load-example").hidden = isSample;
    compare.value = 50;
    updateSplit();
    setView("print");
    render();
    preview.hidden = true;
    sheet.hidden = false;
    status.textContent = `${name} ready to print.`;
  } catch (problem) {
    if (request !== loadRequest) return;
    message(problem instanceof RangeError ? problem.message : "This image could not be opened. Try another supported image file.");
    if (!source) preview.textContent = "Open or drop an image to start.";
  } finally {
    if (request === loadRequest) {
      loading = false;
      updateExport();
    }
  }
}

function loadSample() {
  return openSource("./assets/goldstone.jpg", "Goldstone after dark", true);
}

async function openFile(file) {
  if (!file) return;
  const genericType = !file.type || file.type === "application/octet-stream";
  if (!fileTypes.has(file.type) && !(genericType && filePattern.test(file.name))) {
    message("Choose a JPEG, PNG, WebP, AVIF or GIF image.");
    return;
  }
  if (file.size > maxFileSize) {
    message("Choose an image that is 32 MB or smaller.");
    return;
  }
  const url = URL.createObjectURL(file);
  try {
    await openSource(url, file.name);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(blob, extension, name) {
  const stem = name.replace(filePattern, "").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 100);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${stem || "imprint"}-print.${extension}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function pngFile(geometry, options) {
  const canvas = document.createElement("canvas");
  paint(canvas, geometry, options, EXPORT_EDGE);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("PNG encoding failed."));
    }, "image/png");
  });
}

async function exportPrint(event) {
  event.preventDefault();
  if (exportButton.disabled) return;
  exporting = true;
  updateExport();
  message();

  try {
    const options = render();
    const { name } = source;
    const format = byId("format").value;
    const blob = format === "svg"
      ? new Blob([vectorFile(print, options)], { type: "image/svg+xml" })
      : await pngFile(print, options);
    download(blob, format, name);
    status.textContent = `${format.toUpperCase()} print downloaded.`;
  } catch {
    message("The print could not be exported. Please try again.");
  } finally {
    exporting = false;
    updateExport();
  }
}

byId("open-image").addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  openFile(fileInput.files[0]);
  fileInput.value = "";
});
byId("load-example").addEventListener("click", loadSample);
byId("help-button").addEventListener("click", () => byId("help-dialog").showModal());
byId("format").addEventListener("change", syncSettings);

form.addEventListener("input", queueRender);
form.addEventListener("reset", queueRender);
form.addEventListener("submit", exportPrint);

document.querySelector(".views").addEventListener("change", event => setView(event.target.value));
compare.addEventListener("input", updateSplit);

function setSplitFromPointer(event) {
  const bounds = compare.getBoundingClientRect();
  compare.value = Math.round(((event.clientX - bounds.left) / bounds.width) * 100);
  updateSplit();
}
compare.addEventListener("pointerdown", event => {
  if (event.button !== 0) return;
  event.preventDefault();
  compare.focus();
  compare.setPointerCapture(event.pointerId);
  setSplitFromPointer(event);
});
compare.addEventListener("pointermove", event => {
  if (compare.hasPointerCapture(event.pointerId)) setSplitFromPointer(event);
});

const overlay = byId("drop-overlay");
function hasFiles(event) {
  return Array.from(event.dataTransfer.types).includes("Files");
}

document.addEventListener("dragover", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  const overStage = stage.contains(event.target);
  event.dataTransfer.dropEffect = overStage ? "copy" : "none";
  overlay.hidden = !overStage;
});
stage.addEventListener("dragleave", event => {
  if (!stage.contains(event.relatedTarget)) overlay.hidden = true;
});
document.addEventListener("drop", event => {
  if (!hasFiles(event)) return;
  event.preventDefault();
  overlay.hidden = true;
  if (stage.contains(event.target)) openFile(event.dataTransfer.files[0]);
});

updateSplit();
loadSample();
