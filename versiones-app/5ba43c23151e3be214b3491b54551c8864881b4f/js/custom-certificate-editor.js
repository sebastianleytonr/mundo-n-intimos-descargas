"use strict";

// El borrador y su vista previa viven en la ventana que está escribiendo.
window.CustomCertificateEditor = (() => {
  function start(details, save) {
    details.innerHTML = `
      <summary>Personalizado</summary>
      <form class="custom-certificate-form">
        <canvas width="480" height="480" role="img" aria-label="Vista previa del certificado"></canvas>
        <div class="custom-certificate-fields">
          <label>Texto del certificado
            <input type="text" maxlength="80" autocomplete="off" placeholder="Ej.: Reina del ranking" title="Hasta 80 caracteres" required>
          </label>
          <button type="submit" disabled>Guardar certificado</button>
          <p role="status" aria-live="polite"></p>
        </div>
      </form>`;
    const form = details.querySelector("form");
    const input = form.querySelector("input");
    const button = form.querySelector("button");
    const canvas = form.querySelector("canvas");
    const feedback = form.querySelector('[role="status"]');
    let available = false;
    let saving = false;
    let retryId = null;

    const text = () => input.value.trim().normalize("NFC");

    function controls() {
      input.disabled = !available || saving;
      button.disabled = input.disabled || !text();
      button.textContent = saving ? "Guardando…" : "Guardar certificado";
    }

    function announce(message, error = false) {
      feedback.classList.toggle("is-error", error);
      feedback.textContent = message;
    }

    function preview() {
      if (!details.open) return;
      const label = text();
      canvas.setAttribute("aria-label", label ? `Vista previa del certificado: ${label}` : "Vista previa del certificado en blanco");
      CustomCertificate.draw(canvas, label).catch(error => announce(error.message, true));
    }

    details.addEventListener("toggle", preview);
    input.addEventListener("input", () => {
      retryId = null;
      announce("");
      controls();
      preview();
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (button.disabled) return;
      const label = text();
      saving = true;
      controls();
      announce("");
      try {
        retryId ||= crypto.randomUUID();
        await save(label, retryId);
        retryId = null;
        input.value = "";
        announce(`“${label}” guardado en Certificados.`);
        preview();
      } catch (error) {
        announce(error.message || "No se pudo guardar el certificado. Volvé a intentarlo.", true);
      } finally {
        saving = false;
        controls();
      }
    });
    controls();
    return { setAvailable(value) { available = Boolean(value); controls(); } };
  }
  return Object.freeze({ start });
})();
