const TEMPLATE = {
  canvasSize: 1024,
  iconSize: 824,
  padding: 100,
  cornerRadius: 185.4,
  shadowBlur: 28,
  shadowOffsetY: 12,
};

const ICONSET_SIZES = [
  ["icon_16x16.png", 16],
  ["icon_16x16@2x.png", 32],
  ["icon_32x32.png", 32],
  ["icon_32x32@2x.png", 64],
  ["icon_128x128.png", 128],
  ["icon_128x128@2x.png", 256],
  ["icon_256x256.png", 256],
  ["icon_256x256@2x.png", 512],
  ["icon_512x512.png", 512],
  ["icon_512x512@2x.png", 1024],
];

const previewCanvas = document.querySelector("#preview-canvas");
const uploadInput = document.querySelector("#icon-upload");
const backgroundColorInput = document.querySelector("#background-color");
const transparentBackgroundInput = document.querySelector("#transparent-background");
const includeShadowInput = document.querySelector("#include-shadow");
const downloadPngButton = document.querySelector("#download-png");
const downloadIconsetButton = document.querySelector("#download-iconset");
const statusElement = document.querySelector("#status");
const dropzone = document.querySelector(".dropzone");

const previewContext = previewCanvas.getContext("2d");
let currentImage = null;
let currentFileStem = "mac-logo";

function setStatus(message) {
  statusElement.textContent = message;
}

function getFileStem(fileName) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "mac-logo";
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not load that image."));
    };

    image.src = url;
  });
}

function addRoundedRectPath(context, x, y, width, height, radius) {
  context.beginPath();

  if (typeof context.roundRect === "function") {
    context.roundRect(x, y, width, height, radius);
    return;
  }

  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.arcTo(x + width, y, x + width, y + radius, radius);
  context.lineTo(x + width, y + height - radius);
  context.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  context.lineTo(x + radius, y + height);
  context.arcTo(x, y + height, x, y + height - radius, radius);
  context.lineTo(x, y + radius);
  context.arcTo(x, y, x + radius, y, radius);
  context.closePath();
}

function getCoverCrop(image) {
  const sourceSize = Math.min(image.naturalWidth, image.naturalHeight);
  return {
    x: (image.naturalWidth - sourceSize) / 2,
    y: (image.naturalHeight - sourceSize) / 2,
    size: sourceSize,
  };
}

function createCanvas(size) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function createMaskCanvas(size) {
  const scale = size / TEMPLATE.canvasSize;
  const canvas = createCanvas(size);
  const context = canvas.getContext("2d");

  context.fillStyle = "#000000";
  addRoundedRectPath(
    context,
    TEMPLATE.padding * scale,
    TEMPLATE.padding * scale,
    TEMPLATE.iconSize * scale,
    TEMPLATE.iconSize * scale,
    TEMPLATE.cornerRadius * scale,
  );
  context.fill();

  return canvas;
}

function renderMacIcon(size) {
  const canvas = size === TEMPLATE.canvasSize ? previewCanvas : createCanvas(size);
  const context = canvas.getContext("2d");
  const scale = size / TEMPLATE.canvasSize;
  const iconX = TEMPLATE.padding * scale;
  const iconY = TEMPLATE.padding * scale;
  const iconSize = TEMPLATE.iconSize * scale;
  const radius = TEMPLATE.cornerRadius * scale;

  context.clearRect(0, 0, size, size);

  if (!currentImage) {
    context.save();
    context.strokeStyle = "rgba(255, 255, 255, 0.22)";
    context.lineWidth = 3 * scale;
    addRoundedRectPath(context, iconX, iconY, iconSize, iconSize, radius);
    context.stroke();
    context.restore();
    return canvas;
  }

  if (includeShadowInput.checked) {
    context.save();
    context.shadowColor = "rgba(0, 0, 0, 0.5)";
    context.shadowBlur = TEMPLATE.shadowBlur * scale;
    context.shadowOffsetX = 0;
    context.shadowOffsetY = TEMPLATE.shadowOffsetY * scale;
    context.drawImage(createMaskCanvas(size), 0, 0);
    context.restore();

    context.save();
    context.globalCompositeOperation = "destination-out";
    addRoundedRectPath(context, iconX, iconY, iconSize, iconSize, radius);
    context.fill();
    context.restore();
  }

  context.save();
  addRoundedRectPath(context, iconX, iconY, iconSize, iconSize, radius);
  context.clip();

  if (!transparentBackgroundInput.checked) {
    context.fillStyle = backgroundColorInput.value;
    context.fillRect(iconX, iconY, iconSize, iconSize);
  }

  const crop = getCoverCrop(currentImage);
  context.drawImage(
    currentImage,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    iconX,
    iconY,
    iconSize,
    iconSize,
  );
  context.restore();

  return canvas;
}

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }

      reject(new Error("Could not export the icon."));
    }, "image/png");
  });
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.click();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeCrcTable() {
  const table = new Uint32Array(256);

  for (let index = 0; index < 256; index += 1) {
    let value = index;

    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }

    table[index] = value >>> 0;
  }

  return table;
}

const crcTable = makeCrcTable();

function crc32(bytes) {
  let crc = 0xffffffff;

  for (let index = 0; index < bytes.length; index += 1) {
    crc = crcTable[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function createHeader(signature, byteLength) {
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  view.setUint32(0, signature, true);
  return view;
}

function createLocalHeader(fileNameBytes, checksum, byteLength) {
  const view = createHeader(0x04034b50, 30);

  view.setUint16(4, 20, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, 0, true);
  view.setUint32(14, checksum, true);
  view.setUint32(18, byteLength, true);
  view.setUint32(22, byteLength, true);
  view.setUint16(26, fileNameBytes.length, true);

  return view.buffer;
}

function createCentralHeader(fileNameBytes, checksum, byteLength, offset) {
  const view = createHeader(0x02014b50, 46);

  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, 0, true);
  view.setUint32(16, checksum, true);
  view.setUint32(20, byteLength, true);
  view.setUint32(24, byteLength, true);
  view.setUint16(28, fileNameBytes.length, true);
  view.setUint32(42, offset, true);

  return view.buffer;
}

function createEndRecord(fileCount, centralSize, centralOffset) {
  const view = createHeader(0x06054b50, 22);

  view.setUint16(8, fileCount, true);
  view.setUint16(10, fileCount, true);
  view.setUint32(12, centralSize, true);
  view.setUint32(16, centralOffset, true);

  return view.buffer;
}

async function createZip(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let centralSize = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const fileBytes = new Uint8Array(await entry.blob.arrayBuffer());
    const checksum = crc32(fileBytes);
    const localHeader = createLocalHeader(nameBytes, checksum, fileBytes.length);
    const centralHeader = createCentralHeader(nameBytes, checksum, fileBytes.length, offset);

    localParts.push(localHeader, nameBytes, fileBytes);
    centralParts.push(centralHeader, nameBytes);

    offset += localHeader.byteLength + nameBytes.byteLength + fileBytes.byteLength;
    centralSize += centralHeader.byteLength + nameBytes.byteLength;
  }

  const endRecord = createEndRecord(entries.length, centralSize, offset);
  return new Blob([...localParts, ...centralParts, endRecord], { type: "application/zip" });
}

async function handleFile(file) {
  if (!file.type.startsWith("image/")) {
    setStatus("Please choose an image file.");
    return;
  }

  try {
    currentImage = await loadImage(file);
    currentFileStem = getFileStem(file.name);
    renderMacIcon(TEMPLATE.canvasSize);

    downloadPngButton.disabled = false;
    downloadIconsetButton.disabled = false;

    const isSquare = currentImage.naturalWidth === currentImage.naturalHeight;
    setStatus(
      isSquare
        ? `Loaded ${currentImage.naturalWidth} x ${currentImage.naturalHeight}. Ready to download.`
        : `Loaded ${currentImage.naturalWidth} x ${currentImage.naturalHeight}. It will be center-cropped to square.`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load that image.";

    currentImage = null;
    downloadPngButton.disabled = true;
    downloadIconsetButton.disabled = true;
    setStatus(message);
    renderMacIcon(TEMPLATE.canvasSize);
  }
}

uploadInput.addEventListener("change", () => {
  const files = uploadInput.files;
  const file = files ? files[0] : null;

  if (file) {
    handleFile(file);
  }
});

dropzone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropzone.classList.add("is-dragging");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("is-dragging");
});

dropzone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropzone.classList.remove("is-dragging");

  const file = event.dataTransfer.files[0];

  if (file) {
    handleFile(file);
  }
});

backgroundColorInput.addEventListener("input", () => renderMacIcon(TEMPLATE.canvasSize));
transparentBackgroundInput.addEventListener("change", () => renderMacIcon(TEMPLATE.canvasSize));
includeShadowInput.addEventListener("change", () => renderMacIcon(TEMPLATE.canvasSize));

downloadPngButton.addEventListener("click", async () => {
  if (!currentImage) {
    return;
  }

  const blob = await canvasToBlob(renderMacIcon(TEMPLATE.canvasSize));
  downloadBlob(blob, `${currentFileStem}-mac.png`);
});

downloadIconsetButton.addEventListener("click", async () => {
  if (!currentImage) {
    return;
  }

  setStatus("Building iconset ZIP...");

  const entries = [];

  for (const [fileName, size] of ICONSET_SIZES) {
    const blob = await canvasToBlob(renderMacIcon(size));
    entries.push({
      name: `${currentFileStem}.iconset/${fileName}`,
      blob,
    });
  }

  const zip = await createZip(entries);
  downloadBlob(zip, `${currentFileStem}.iconset.zip`);
  setStatus("Iconset ZIP is ready.");
});

renderMacIcon(TEMPLATE.canvasSize);
