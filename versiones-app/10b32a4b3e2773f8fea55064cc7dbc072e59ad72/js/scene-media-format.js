"use strict";

// Contrato compartido por la página local y el servidor de desarrollo.
(() => {
  const width = 1280;
  const height = 720;
  const types = Object.freeze({ png: "image/png", mp4: "video/mp4" });
  const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const pngHeader = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82];
  const headerSize = 64;
  const initial = Object.freeze({ version: 1, asset: null, volume: 1, items: Object.freeze([]) });
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const fail = (message, code, status) => Object.assign(new Error(message), { code, status });
  const validSize = size => Number.isSafeInteger(size) && size > 0;
  const validId = id => typeof id === "string" && idPattern.test(id);
  const validFormat = format => typeof format === "string" && Object.hasOwn(types, format);
  const validAsset = asset => object(asset) && validId(asset.id) && validFormat(asset.format)
    && validSize(asset.size) && typeof asset.name === "string" && Boolean(asset.name.trim())
    && asset.name.length <= 160 && !/[\u0000-\u001f\u007f]/.test(asset.name);
  const sameFile = (first, second) => first?.format === second.format && first.size === second.size;
  const invalidState = () => fail("El guardado de la pantalla multimedia contiene datos inválidos.", "INVALID_STATE", 400);

  function validateState(state) {
    if (object(state) && Number.isInteger(state.version) && state.version > initial.version) {
      throw fail("La pantalla multimedia requiere una versión más nueva de la página.", "UNSUPPORTED_STATE_VERSION", 409);
    }
    const asset = state?.asset;
    if (!object(state) || state.version !== initial.version
        || !Number.isFinite(state.volume) || state.volume < 0 || state.volume > 1
        || (asset !== null && (!validAsset(asset)
          || (asset.fullscreen !== undefined && (asset.format !== "mp4" || typeof asset.fullscreen !== "boolean"))))) throw invalidState();
    if (state.items !== undefined) {
      if (!Array.isArray(state.items)) throw invalidState();
      const ids = new Set();
      for (const item of state.items) {
        if (!validAsset(item) || ids.has(item.id)
            || (item.loop !== undefined && (item.format !== "mp4" || typeof item.loop !== "boolean"))
            || (asset?.id === item.id && !sameFile(asset, item))) throw invalidState();
        ids.add(item.id);
      }
    }
    return state;
  }

  function referencesForWrite(state, previous) {
    const known = new Map((previous?.items || []).map(item => [item.id, item]));
    const added = (state?.items || []).filter(item => item.id !== state.asset?.id && !sameFile(known.get(item.id), item));
    return state?.asset ? [state.asset, ...added] : added;
  }

  function validateAssetKey(id, format) {
    if (!validId(id) || !validFormat(format)) {
      throw fail("El identificador del archivo multimedia no es válido.", "INVALID_SCENE_MEDIA", 400);
    }
  }

  function validateHeader(format, size, bytes) {
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (format === "png" && size >= 45 && bytes.length >= 24
      && pngHeader.every((byte, index) => bytes[index] === byte)
      && header.getUint32(16) === width && header.getUint32(20) === height) return;

    if (format === "mp4" && validSize(size)) {
      for (let offset = 0; offset + 8 <= bytes.length;) {
        const length = header.getUint32(offset);
        const type = header.getUint32(offset + 4);
        if (type === 0x66747970 && length >= 16 && offset + length <= size) return; // ftyp
        if (length < 8) break;
        offset += length;
      }
    }
    throw fail(format === "png" ? "La imagen debe ser un PNG de 1280 × 720." : "El archivo no es un video MP4 válido.",
      "INVALID_SCENE_MEDIA", 422);
  }

  function verifySize(expected, actual) {
    if (expected !== actual) throw fail("El archivo de la pantalla multimedia cambió en el disco.", "INVALID_SCENE_MEDIA", 409);
  }

  const contract = Object.freeze({ width, height, types, headerSize, initial, validateState, referencesForWrite, validateAssetKey, validateHeader, verifySize });
  if (typeof module === "object" && module.exports) module.exports = contract;
  else window.SceneMediaFormat = contract;
})();
