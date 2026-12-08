"use strict";

(() => {
  // Las copias colocadas en escena y las eliminaciones se refieren a estos UUID estables.
  const entries = [
    ["certificates", "8690ac99-dd6b-49d5-80d8-c1470dd460f1", "coffe", "cert_coffe", 900, 900],
    ["certificates", "a446cd45-a855-460f-8748-a11ae5f00a34", "rockin", "cert_rockin", 878, 850],
    ["certificates", "990e15b7-a67a-408d-8b71-666c9879cfd6", "kevin", "cert_kevin", 900, 900],
    ["certificates", "8c67ebba-bba8-437b-824e-769c2e12eae7", "poe", "cert_poe", 878, 850],
    ["certificates", "2d6d0e5c-8285-401d-9787-27a27bb3b1fd", "aiichan", "cert_aiichan", 680, 680],
    ["my-images", "0025ff9d-8346-40d1-8778-becc596fcd71", "Skibidi Xclein", "skibidi-xclein", 960, 960],
    ["my-images", "072c11af-6aca-4d4b-9f7e-966b94821756", "Rockin calvo", "rockin-calvo", 1663, 946],
    ["my-images", "75e0206b-026d-4a0c-b0d6-6516eaa73b45", "Caquin", "caquin", 1254, 1254],
    ["my-images", "23b4a750-4e13-4b7e-a848-ad2847a27747", "Pelado con casco", "pelado-con-casco", 1312, 1199],
    ["my-images", "4f92d31a-8dd9-474d-8b3e-6d4b2c6653de", "Cuchillo", "cuchillo", 400, 400],
    ["my-images", "a5601c85-18a7-492b-bb8f-1313bdae4246", "Ratin Xclein", "ratin-xclein", 1039, 1514],
    ["my-images", "0475e71b-24dd-46b4-b6d1-348f488dd15c", "Dictador Xclein", "dictador-xclein", 1663, 946],
  ].map(([category, id, name, filename, width, height]) => Object.freeze({
    id, name, width, height, category, url: `assets/${category}/${filename}.png`,
  }));
  // UUID de los PNG cargados antes de incluir los mismos recursos en el paquete.
  const legacyToBundled = new Map([
    ["9e915961-7b76-4b10-9aca-a50bd9e1f5b8", "8690ac99-dd6b-49d5-80d8-c1470dd460f1"],
    ["8bcf8e43-9336-4447-8c25-bba4e29d4b74", "a446cd45-a855-460f-8748-a11ae5f00a34"],
    ["d50ae3a9-5dcf-454c-8f39-99a8aa030bd6", "990e15b7-a67a-408d-8b71-666c9879cfd6"],
    ["f5b370dd-aa00-436a-8417-ba2a32135b46", "8c67ebba-bba8-437b-824e-769c2e12eae7"],
    ["a8b246a9-7396-4552-be30-c0ca6fc7ccb1", "2d6d0e5c-8285-401d-9787-27a27bb3b1fd"],
    ["09139dae-1113-4e49-b0ac-9d81723099f3", "0025ff9d-8346-40d1-8778-becc596fcd71"],
    ["59c1da61-d1f4-4eda-89c9-0d9595a70fe2", "072c11af-6aca-4d4b-9f7e-966b94821756"],
    ["b199d6cc-a23b-4218-930f-48081970a443", "75e0206b-026d-4a0c-b0d6-6516eaa73b45"],
    ["72a8ab55-ff41-40bf-b4b3-fa1fcdf1afc2", "23b4a750-4e13-4b7e-a848-ad2847a27747"],
    ["084737d2-6e24-4ff7-8193-6a2e84500adb", "4f92d31a-8dd9-474d-8b3e-6d4b2c6653de"],
    ["be725d7a-59e2-434e-bbf9-8e5c9f32b825", "a5601c85-18a7-492b-bb8f-1313bdae4246"],
    ["147dc357-76f8-4d85-aae1-e5fe5c16a437", "0475e71b-24dd-46b4-b6d1-348f488dd15c"],
  ]);
  const bundledToLegacy = new Map(Array.from(legacyToBundled, ([legacy, bundled]) => [bundled, legacy]));
  const removalFields = { certificates: "removedBundledCertificates", "my-images": "removedBundledImages" };

  function get(id) {
    return entries.find(item => item.id === id);
  }

  function validRemovals(catalog) {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    return Object.values(removalFields).every(field => {
      const ids = catalog[field];
      return ids === undefined || Array.isArray(ids) && ids.every(id => typeof id === "string" && uuid.test(id)) && new Set(ids).size === ids.length;
    });
  }

  function list(catalog) {
    const stored = new Set(catalog.items.map(item => item.id));
    return entries.filter(({ category, id }) => !stored.has(id) && !catalog[removalFields[category]]?.includes(id));
  }

  function duplicateId(item) {
    if (!item) return;
    const bundledId = legacyToBundled.get(item.id);
    if (bundledId && get(bundledId).category === item.category) return bundledId;
    if (get(item.id)?.category === item.category) return bundledToLegacy.get(item.id);
  }

  function combine(catalog, stored) {
    const bundled = list(catalog);
    // Preferir los certificados ya cargados y las imágenes transparentes del paquete.
    const hiddenCertificates = new Set(stored.filter(item => item.category === "certificates").map(duplicateId));
    const hiddenImages = new Set(bundled.filter(item => item.category === "my-images").map(duplicateId));
    return [
      ...bundled.filter(item => !hiddenCertificates.has(item.id)),
      ...stored.filter(item => item.category !== "my-images" || !hiddenImages.has(item.id)),
    ];
  }

  function remove(catalog, id) {
    const stored = catalog.items.find(entry => entry.id === id);
    const item = get(id) || get(duplicateId(stored));
    const next = { ...catalog, items: catalog.items.filter(entry => entry.id !== id
      && !(entry.category === item?.category && duplicateId(entry) === id)) };
    if (item) {
      const field = removalFields[item.category];
      if (!catalog[field]?.includes(item.id)) next[field] = [...(catalog[field] || []), item.id];
    }
    return next;
  }

  const catalog = Object.freeze({ get, list, combine, duplicateId, validRemovals, remove });
  if (typeof module === "object" && module.exports) module.exports = catalog;
  else window.BundledLibrary = catalog;
})();
