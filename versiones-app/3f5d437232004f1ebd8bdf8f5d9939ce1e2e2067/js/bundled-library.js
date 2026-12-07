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

  function remove(catalog, id) {
    const next = { ...catalog, items: catalog.items.filter(item => item.id !== id) };
    const item = get(id);
    if (item) {
      const field = removalFields[item.category];
      if (!catalog[field]?.includes(id)) next[field] = [...(catalog[field] || []), id];
    }
    return next;
  }

  const catalog = Object.freeze({ get, list, validRemovals, remove });
  if (typeof module === "object" && module.exports) module.exports = catalog;
  else window.BundledLibrary = catalog;
})();
