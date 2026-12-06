"use strict";

window.AnimationAssets = (() => {
  const isWindows = /^win/i.test(navigator.userAgentData?.platform || navigator.platform || "");
  const longPathMessage = "La ruta de la animación es demasiado larga para el navegador. Consultá Opciones → Permisos Requeridos en la escena.";

  function exceedsWindowsFilePath(url) {
    if (!isWindows) return false;
    const file = new URL(url, document.baseURI);
    if (file.protocol !== "file:") return false;
    const path = decodeURIComponent(file.pathname);
    const length = file.host ? path.length + file.host.length + 2 : path.replace(/^\/(?=[a-z]:\/)/i, "").length;
    return length >= 260;
  }

  return Object.freeze({ exceedsWindowsFilePath, longPathMessage });
})();
