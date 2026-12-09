"use strict";

// La escena y su control usan los mismos archivos locales y la misma duración.
window.ScreenAnimationCatalog = (() => {
  const base = new URL("../assets/screen-animations/", document.currentScript.src);
  const cameraAsset = file => new URL(`../camera-animations/${file}`, base).href;
  const loveCast = { sofi: cameraAsset("sofi.png"), kevin: cameraAsset("kevin.png"), dan: cameraAsset("dan.png") };
  const loveChainCast = Object.fromEntries(["kevin", "dan", "poe", "aii-chan", "rockin", "coffee", "liten"]
    .map(name => [name, new URL(`love-chain/${name}.webp`, base).href]));
  const poeVideo = "../reveals/confesion-poe.mp4";
  return [
    {
      id: "confesion-poe", createdAt: "2026-12-09T15:18:00-03:00", label: "confesion Poe",
      intro: 2400, outro: 1200, danceDuration: 9600, duration: 19907, image: loveChainCast.poe,
      danceSound: "circo-piano.wav", danceBpm: 150,
      video: poeVideo, sound: poeVideo, soundFromVideo: true, emblem: "🌈",
    },
    {
      id: "liten-vs-poe", createdAt: "2026-12-07T01:29:27-03:00", label: "Liten vs Poe", duration: 14700,
      video: "liten-vs-poe.mp4", sound: "liten-vs-poe.mp4", emblem: "🏁",
    },
    {
      id: "divine-descent", label: "Descenso celestial", duration: 10000,
      image: "celestial-character.webp", sound: "angelic.wav", emblem: "✧",
    },
    {
      id: "kevin-dan-love", label: "Kevin y Dan", duration: 12000,
      images: loveCast, castLabel: "Sofi, Kevin y Dan",
      sound: cameraAsset("kisses.wav"), optionalSoundLabel: "los besitos", volume: .78, emblem: "💋",
    },
    {
      id: "kevin-dan-samus", createdAt: "2026-12-06T19:25:16-03:00", label: "Kevin, Dan y Samus", duration: LoveChainTimeline.danSamus.duration,
      images: { kevin: loveChainCast.kevin, dan: loveChainCast.dan, samus: new URL("dan-samus/samus.webp", base).href,
        samusKiss: new URL("dan-samus/samus-kiss.webp", base).href },
      castLabel: "Kevin, Dan y Samus", sound: "dan-samus/score.mp3",
      optionalSoundLabel: "la música y los efectos", syncSound: true, volume: .86, emblem: "💋",
    },
    {
      id: "love-chain", createdAt: "2026-12-06T19:25:16-03:00", label: "Cadena de amor", duration: LoveChainTimeline.duration,
      images: loveChainCast, castLabel: "Cadena de amor",
      sound: "love-chain/score.mp3", syncSound: true, volume: .86, emblem: "💞",
    },
    {
      id: "peladas-nucleares", createdAt: "2026-12-06T19:25:16-03:00", label: "Liten y Coffee · Fricción nuclear", duration: 10000,
      video: "friccion-nuclear.webm", sound: "friccion-nuclear.wav", emblem: "💥",
    },
    {
      id: "mario-figueroa", label: "Mario Figueroa", duration: 17413,
      image: "wesker.webp", sound: "mario-figueroa.wav", emblem: "",
    },
    {
      id: "don-cangrejo", label: "Me gusta el dinero", duration: 2500,
      image: "don-cangrejo.svg", sound: "me-gusta-el-dinero.mp3", emblem: "",
    },
    {
      id: "batman-eduardo", label: "Batman de Eduardo", duration: 12830,
      image: "batman-eduardo.png", sound: "batman-eduardo.mp3", emblem: "",
    },
    {
      id: "liten", label: "Liten", duration: 1300,
      image: "liten.png", sound: "liten.mp3", emblem: "",
    },
    {
      id: "aii-chan-diabla", label: "aii chan diabla", duration: 14000, intro: 2000, outro: 260,
      video: "aii-chan-diabla.webm", sound: "aii-chan-diabla.wav", emblem: "🔥",
    },
    {
      id: "rockin-bowser", label: "Rockin: Soy tuyo bowser", duration: 5806,
      video: "rockin-bowser.mp4", sound: "rockin-bowser.mp4", emblem: "🎷",
    },
    {
      id: "a-la-caza", createdAt: "2026-12-06T10:50:31-03:00", label: "dino-chan", duration: 12347,
      video: "a-la-caza.webm", sound: "a-la-caza.webm", optionalSoundLabel: "las pisadas", emblem: "🐾",
    },
    {
      id: "rat-invasion", createdAt: "2026-12-06T10:50:31-03:00", label: "ratinXclein", duration: 9600,
      image: "rata-poses.png", sound: "rata-pisadas-y-mordida.wav",
      optionalSoundLabel: "las pisadas y la mordida", volume: .65, emblem: "🐀",
    },
    {
      id: "gracias-candy", label: "¡Gracias Candy!", duration: 9600,
      image: "../reveals/kirby.webp", sound: "gracias-candy.wav", emblem: "🍬",
    },
    {
      id: "gracias-jean-carlos", label: "Gracias Jean Carlos", duration: 15000,
      image: "gracias-jean-carlos-cast.png", background: "gracias-jean-carlos-arena.png",
      sound: "gracias-jean-carlos.mp3", syncSound: true, emblem: "⚡",
    },
  ].map(card => {
    const resolved = { ...card, sound: new URL(card.sound, base).href };
    if (card.image) resolved.image = new URL(card.image, base).href;
    if (card.background) resolved.background = new URL(card.background, base).href;
    if (card.video) resolved.video = new URL(card.video, base).href;
    if (card.danceSound) resolved.danceSound = new URL(card.danceSound, base).href;
    return resolved;
  });
})();
