"use strict";

// All dependencies are classic local scripts, including the embedded RAR WASM.
// No fetch(), server, temporary extraction paths or network service is used.
window.BrowserArchives = (() => {
  const MAX_UPLOAD = 100 * 1024 * 1024;
  const MAX_FILE = 40 * 1024 * 1024;
  const MAX_TOTAL = 256 * 1024 * 1024;
  const MAX_ENTRIES = 10000;
  const MAX_PIXELS = 50_000_000;
  const RANK_IMAGE_HEIGHT = 720;
  const extensions = /\.(png|apng|jpe?g|jfif|jpe|webp|gif|avif|tiff?|bmp|svg|heif|heic|ico|jxl|jp2)$/i;
  let queue = Promise.resolve();

  function fail(message, code = "INVALID_ARCHIVE") {
    throw Object.assign(new Error(message), { code });
  }

  function candidate(name, directory) {
    if (directory || name.includes("\0")) return null;
    const parts = name.replace(/\\/g, "/").split("/");
    if (parts.includes("__MACOSX")) return null;
    if (!parts.at(-1)) return null;
    const filenameMatch = /^([1-9]|10)\.[^.]+$/.exec(parts.at(-1));
    const folderMatch = /^([1-9]|10)$/.exec(parts.at(-2) || "");
    const filenameRank = filenameMatch ? Number(filenameMatch[1]) : null;
    const folderRank = folderMatch ? Number(folderMatch[1]) : null;
    return filenameRank || folderRank ? { rank: filenameRank || folderRank, filenameRank, folderRank, name } : null;
  }

  function rankedImages(decoded) {
    const collect = field => {
      const images = new Map();
      let duplicate = null;
      for (const { entry, image } of decoded) {
        const rank = entry[field];
        if (!rank) continue;
        if (images.has(rank)) duplicate ??= rank;
        else images.set(rank, { ...image, rank });
      }
      const missing = Array.from({ length: 10 }, (_, index) => index + 1).filter(rank => !images.has(rank));
      return { images, duplicate, missing };
    };
    const folders = collect("folderRank");
    const filenames = collect("filenameRank");
    // Detect a complete layout, keeping legacy 1/1.png ... 1/10.png valid.
    // If both layouts fit, the immediate parent defines the rank.
    const valid = [folders, filenames].find(layout => !layout.duplicate && !layout.missing.length);
    if (valid) return [...valid.images.values()].sort((a, b) => a.rank - b.rank);
    const layout = decoded.some(({ entry }) => entry.folderRank && !entry.filenameRank) ? folders : filenames;
    if (layout.duplicate) fail(`Hay más de una imagen para el puesto ${layout.duplicate}. Dejá solo una por número; si usás carpetas numeradas, cada una debe contener una sola imagen.`, "DUPLICATE_IMAGES");
    fail(`Faltan las imágenes: ${layout.missing.join(", ")}. Usá nombres del 1 al 10 o una imagen dentro de cada carpeta padre numerada del 1 al 10.`, "MISSING_IMAGES");
  }

  function sizeCheck(size, total) {
    if (!Number.isSafeInteger(size) || size < 0 || size > MAX_FILE || total > MAX_TOTAL) fail("El archivo es demasiado grande: máximo 40 MB por imagen y 256 MB descomprimidos.", "TOO_LARGE");
  }

  const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
    for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1;
    return value >>> 0;
  });

  function crc32(data) {
    let crc = 0xffffffff;
    for (const byte of data) crc = crcTable[(crc ^ byte) & 255] ^ crc >>> 8;
    return (crc ^ 0xffffffff) >>> 0;
  }

  function unzip(data) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let end = -1;
    for (let offset = data.length - 22; offset >= Math.max(0, data.length - 65557); offset--) {
      if (view.getUint32(offset, true) === 0x06054b50 && offset + 22 + view.getUint16(offset + 20, true) === data.length) { end = offset; break; }
    }
    if (end < 0) fail("El ZIP está incompleto o no contiene un directorio válido.");
    if (view.getUint16(end + 4, true) || view.getUint16(end + 6, true)) fail("No se admiten ZIP divididos en varios archivos.");
    const count = view.getUint16(end + 10, true);
    const directorySize = view.getUint32(end + 12, true);
    let offset = view.getUint32(end + 16, true);
    if (count === 65535 || directorySize === 0xffffffff || offset === 0xffffffff) fail("Este ZIP usa ZIP64. Volvé a comprimir las diez imágenes como un ZIP estándar.");
    if (count > MAX_ENTRIES) fail("El archivo contiene demasiadas entradas.", "TOO_LARGE");
    if (view.getUint16(end + 8, true) !== count || offset + directorySize !== end) fail("El directorio del ZIP está dañado.");
    const directoryStart = offset;
    const selected = [];
    let total = 0;
    for (let index = 0; index < count; index++) {
      if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) fail("El ZIP está dañado.");
      const flags = view.getUint16(offset + 8, true);
      const method = view.getUint16(offset + 10, true);
      const crc = view.getUint32(offset + 16, true);
      const packed = view.getUint32(offset + 20, true);
      const unpacked = view.getUint32(offset + 24, true);
      const nameLength = view.getUint16(offset + 28, true);
      const extraLength = view.getUint16(offset + 30, true);
      const commentLength = view.getUint16(offset + 32, true);
      const local = view.getUint32(offset + 42, true);
      const next = offset + 46 + nameLength + extraLength + commentLength;
      if (next > end) fail("El ZIP está incompleto.");
      const name = new TextDecoder().decode(data.subarray(offset + 46, offset + 46 + nameLength));
      if (packed === 0xffffffff || unpacked === 0xffffffff || local === 0xffffffff) fail("Este ZIP usa ZIP64. Volvé a comprimir las imágenes como un ZIP estándar.");
      total += unpacked;
      if (total > MAX_TOTAL) fail("El ZIP supera 256 MB descomprimidos.", "TOO_LARGE");
      const item = candidate(name, name.endsWith("/"));
      if (item) {
        sizeCheck(unpacked, total);
        if (flags & 1) fail("Los archivos con contraseña no están admitidos.", "ENCRYPTED_ARCHIVE");
        if (![0, 8].includes(method)) fail("Este ZIP utiliza una compresión no compatible. Guardalo como un ZIP estándar.");
        if (local + 30 > directoryStart || view.getUint32(local, true) !== 0x04034b50) fail("El ZIP contiene una entrada dañada.");
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        if (start + packed > directoryStart) fail("El ZIP contiene una imagen incompleta.");
        selected.push({ ...item, method, crc, packed, unpacked, start });
      }
      offset = next;
    }
    if (offset !== end) fail("El directorio del ZIP contiene datos inesperados.");
    // All advertised sizes are validated before any entry is decompressed.
    return selected.map(item => {
      const packed = data.subarray(item.start, item.start + item.packed);
      let output;
      if (item.method === 0) output = packed.slice();
      else {
        const chunks = [];
        let length = 0;
        const inflater = new pako.Inflate({ raw: true, chunkSize: 65536 });
        inflater.onData = chunk => {
          length += chunk.length;
          if (length > item.unpacked || length > MAX_FILE) fail("La imagen descomprimida supera el tamaño declarado.", "TOO_LARGE");
          chunks.push(chunk);
        };
        inflater.push(packed, true);
        if (inflater.err || !inflater.ended) fail("No se pudo descomprimir una imagen del ZIP.");
        output = new Uint8Array(length);
        let cursor = 0;
        for (const chunk of chunks) { output.set(chunk, cursor); cursor += chunk.length; }
      }
      if (output.length !== item.unpacked || crc32(output) !== item.crc) fail(`La imagen ${item.name} está dañada dentro del ZIP.`);
      return { ...item, data: output };
    });
  }

  async function unrar(data) {
    const extractor = await UnrarBrowser.createExtractorFromData({ data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) });
    try {
      const list = extractor.getFileList();
      if (list.arcHeader.flags.volume) fail("Elegí un RAR completo; no se admiten archivos divididos en volúmenes.");
      const selected = new Map();
      let total = 0;
      let count = 0;
      for (const header of list.fileHeaders) {
        if (++count > MAX_ENTRIES) fail("El archivo contiene demasiadas entradas.", "TOO_LARGE");
        if (!header.flags.directory) { total += header.unpSize; sizeCheck(header.unpSize, total); }
        const item = candidate(header.name, header.flags.directory);
        if (!item) continue;
        if (header.flags.encrypted) fail("Los archivos con contraseña no están admitidos.", "ENCRYPTED_ARCHIVE");
        if (selected.has(header.name)) fail(`Hay dos entradas con el nombre ${header.name}.`, "DUPLICATE_IMAGES");
        selected.set(header.name, item);
      }
      const result = [];
      for (const file of extractor.extract({ files: header => selected.has(header.name) }).files) {
        if (!file.extraction) fail("El RAR no pudo completar una imagen.");
        sizeCheck(file.extraction.length, total);
        result.push({ ...selected.get(file.fileHeader.name), data: file.extraction });
      }
      return result;
    } finally {
      if (extractor._archive) extractor.closeArc();
    }
  }

  function dimensions(width, height) {
    if (!width || !height || width * height > MAX_PIXELS || Math.round(width * RANK_IMAGE_HEIGHT / height) > 16384) fail("La imagen tiene dimensiones demasiado grandes.", "INVALID_IMAGE");
  }

  function mime(data) {
    if (data[0] === 137 && data[1] === 80) return "image/png";
    if (data[0] === 255 && data[1] === 216) return "image/jpeg";
    if (data[0] === 71 && data[1] === 73) return "image/gif";
    if (data[0] === 66 && data[1] === 77) return "image/bmp";
    const text = new TextDecoder().decode(data.subarray(0, 4096));
    if (/^RIFF[\s\S]{4}WEBP/.test(text)) return "image/webp";
    if (text.slice(4, 8) === "ftyp" && /avif|avis/.test(text.slice(8, 32))) return "image/avif";
    if (/<svg(?:\s|>)/i.test(text)) return "image/svg+xml";
    return "application/octet-stream";
  }

  async function decode(entry) {
    const bytes = entry.data;
    const isTiff = bytes.length > 8 && ((bytes[0] === 73 && bytes[1] === 73 && bytes[2] === 42) || (bytes[0] === 77 && bytes[1] === 77 && bytes[3] === 42));
    if (isTiff) {
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const ifds = UTIF.decode(buffer);
      const ifd = ifds.find(item => item.t256?.[0] && item.t257?.[0]);
      if (!ifd) fail("El TIFF no contiene una imagen legible.", "INVALID_IMAGE");
      dimensions(ifd.t256[0], ifd.t257[0]);
      UTIF.decodeImage(buffer, ifd, ifds);
      const rgba = UTIF.toRGBA8(ifd);
      const canvas = document.createElement("canvas");
      canvas.width = ifd.width;
      canvas.height = ifd.height;
      canvas.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), ifd.width, ifd.height), 0, 0);
      const orientation = ifd.t274?.[0] || 1;
      return { source: canvas, width: canvas.width, height: canvas.height, orientation, close() { canvas.width = canvas.height = 0; } };
    }
    const type = mime(bytes);
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      dimensions(image.naturalWidth, image.naturalHeight);
      return { source: image, width: image.naturalWidth, height: image.naturalHeight, orientation: 1, close() { URL.revokeObjectURL(url); image.src = ""; } };
    } catch (error) { URL.revokeObjectURL(url); throw error; }
  }

  async function toPng(entry) {
    const decoded = await decode(entry);
    try {
      const { source, width, height, orientation } = decoded;
      const rotated = orientation >= 5 && orientation <= 8;
      const orientedWidth = rotated ? height : width;
      const orientedHeight = rotated ? width : height;
      dimensions(orientedWidth, orientedHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(orientedWidth * RANK_IMAGE_HEIGHT / orientedHeight));
      canvas.height = RANK_IMAGE_HEIGHT;
      const context = canvas.getContext("2d");
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.scale(canvas.width / orientedWidth, canvas.height / orientedHeight);
      const transforms = { 2: [-1, 0, 0, 1, width, 0], 3: [-1, 0, 0, -1, width, height], 4: [1, 0, 0, -1, 0, height], 5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, height, 0], 7: [0, -1, -1, 0, height, width], 8: [0, -1, 1, 0, 0, width] };
      if (transforms[orientation]) context.transform(...transforms[orientation]);
      context.drawImage(source, 0, 0);
      const blob = await new Promise((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("No se pudo convertir a PNG.")), "image/png"));
      return { rank: entry.rank, width: canvas.width, height: canvas.height, data: blob };
    } finally { decoded.close(); }
  }

  async function processFile(file) {
    if (!/\.(zip|rar)$/i.test(file?.name || "")) fail("Elegí un archivo .zip o .rar.", "INVALID_TYPE");
    if (!file.size) fail("El archivo está vacío.", "EMPTY_ARCHIVE");
    if (file.size > MAX_UPLOAD) fail("El archivo supera el máximo de 100 MB.", "TOO_LARGE");
    let entries;
    try {
      const data = new Uint8Array(await file.arrayBuffer());
      entries = /\.rar$/i.test(file.name) ? await unrar(data) : unzip(data);
    } catch (error) {
      if (error.code) throw error;
      if (/PASSWORD|ENCRYPT/i.test(error.reason || "")) fail("Los archivos con contraseña no están admitidos.", "ENCRYPTED_ARCHIVE");
      fail("No se pudo abrir el archivo. Comprobá que sea un ZIP o RAR completo y sin contraseña.");
    }
    const decoded = [];
    for (const entry of entries) {
      let image;
      try { image = await toPng(entry); }
      catch {
        if (extensions.test(entry.name)) fail(`No se pudo leer la imagen ${entry.name}. Puede estar dañada o usar un formato no compatible.`, "INVALID_IMAGE");
        continue;
      }
      decoded.push({ entry, image });
      // Yield between conversions so progress labels and controls remain responsive.
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    return rankedImages(decoded);
  }

  return Object.freeze({ process(file) {
    // The RAR WASM adapter has one extractor at a time.
    const operation = queue.catch(() => {}).then(() => processFile(file));
    queue = operation.then(() => {}, () => {});
    return operation;
  } });
})();
