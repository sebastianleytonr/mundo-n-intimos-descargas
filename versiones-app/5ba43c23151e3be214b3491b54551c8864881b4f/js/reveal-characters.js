"use strict";

// Sprites SVG locales. Las poses comparten caminar, saltar y golpear el bloque.
window.RevealCharacters = (() => {
  const plumberPalette = { r: "#ed3036", b: "#225acb", s: "#ffca8b", h: "#67321c", y: "#ffe58a", w: "#fff8e7" };
  const head = [
    ".....rrrrrr.....", "....rrrrrrrrr...", "....hhswsh......", "...hshssshsss...",
    "...hshhssshsss..", "....hsssshhhh...", ".....sssssss....",
  ];
  const mario = {
    walk1: [...head, "....rrbrrbrr....", "...rrrbyybrrr...", "..ssrrbbbbrrss..", "..sssbbbbbbsss..", "....bbbbbbbb....", "....bbb..bbb....", "...hhh....hhh...", "..hhhh....hhhh..", "................"],
    walk2: [...head, "....rrbrrbrr....", "...rrrbyybrrr...", "..ssrrbbbbrrss..", "..sssbbbbbbsss..", ".....bbbbbb.....", "......bbbbb.....", ".....hhhbb......", ".....hhhhhh.....", "................"],
    jump: ["............ss..", ".....rrrrrr.ss..", "....rrrrrrrrrs..", "....hhswsh.rrr..", "...hshssshsss...", "...hshhssshsss..", "....hsssshhhh...", ".....sssssss....", "...rrrbrrbrrr...", "..ssrrbyybrr....", "..sssbbbbbb.....", "....bbbbbbbb....", "...hbbb..bbbh...", "..hhhh....hhhh..", "................", "................"],
  };
  const luigi = Object.fromEntries(Object.entries(mario).map(([pose, rows]) => {
    const torso = pose === "jump" ? 8 : 7;
    const legs = pose === "jump" ? 12 : 13;
    return [pose, [
      ...rows.slice(0, torso), rows[torso], ...rows.slice(torso, legs),
      pose === "walk2" ? "......bbbbb....." : "....bbb..bbb....",
      ...rows.slice(legs),
    ]];
  }));
  const warioHead = [
    "....yyyyyyyy......", "...yyyyyyyyyy.....", "...yywwwyyyyyyy...", "...hhwswshh.......",
    "..hssshssssppp....", "..hsssssssppppp...", "...sshhhhhhhsss...", "....sswwwwwss.....",
  ];
  const wario = {
    walk1: [...warioHead, "...yybbyybbyyy....", "..yyybbyybbyyyy...", ".wwyybyyyybyyww...", ".wwwbbbbbbbbbww...", "...bbbbbbbbbbb...", "....bbbb.bbbb.....", "...qqqq...qqqq....", "..qqqqq...qqqqq...", "..................", ".................."],
    walk2: [...warioHead, "...yybbyybbyyy....", "..yyybbyybbyyyy...", ".wwyybyyyybyyww...", ".wwwbbbbbbbbbww...", "...bbbbbbbbbbb...", ".....bbbbbbb......", ".....qqqqbb.......", ".....qqqqqq.......", "..................", ".................."],
    jump: ["..............ww..", "....yyyyyyyy..www.", "...yyyyyyyyyy.www.", "...yywwwyyyyyywy..", "...hhwswshh..yyy..", "..hssshssssppp....", "..hsssssssppppp...", "...sshhhhhhhsss...", "....sswwwwwss.....", "...yybbyybbyyy....", "..wwybbyybbyyy....", ".wwwybyyyybyy.....", ".wwbbbbbbbbbbb....", "...bbbbbbbbbbb....", "..qqqqbb.bbqqqq...", ".qqqqq.....qqqqq..", "..................", ".................."],
  };
  const waluigiHead = [
    ".....rrrrrr.....", "....rrwwrrrr....", "....rrrrrrrrrr..", ".....hwswh......", "....hssshsppp...",
    "....hssssspppp..", ".....shhhhsss...", "......sswsss....", "......ssss......",
  ];
  const waluigi = {
    walk1: [...waluigiHead, ".....rrbrrb.....", "....rrrbyybrr...", "....rrrbbbbrr...", "...wwrbbbbbww...", "...wwwbbbbbwww..", ".....bbbbbbb....", ".....bbb.bbb....", ".....bb...bb....", ".....bb...bb....", ".....bb...bb....", "....ooo...ooo...", "...oooo...oooo..", "................"],
    walk2: [...waluigiHead, ".....rrbrrb.....", "....rrrbyybrr...", "....rrrbbbbrr...", "...wwrbbbbbww...", "...wwwbbbbbwww..", ".....bbbbbbb....", "......bbbbb.....", "......bbbb......", "......bbb.......", ".....bb.bb......", "....ooo..oo.....", "....oooooooo....", "................"],
    jump: ["............ww..", ".....rrrrrr.www.", "....rrwwrrr.www.", "....rrrrrrrrrrr.", ".....hwswh..rr..", "....hssshsppp...", "....hssssspppp..", ".....shhhhsss...", "......sswsss....", "......ssss......", ".....rrbrrbrr...", "...wwrrbyybrr...", "...wwwrbbbb.....", ".....bbbbbbb....", ".....bbbbbbb....", "....bbb...bbb...", "....bb.....bb...", "...ooo.....ooo..", "..oooo.....oooo.", "................", "................", "................"],
  };
  const bowserHead = [
    ".........rrr........", ".....ww.rrrr.ww.....", ".....wyoyyyoyw......", "......yywywyy.......",
    ".....yykykyyy.......", ".....yyyyyyyyyy.....", ".....yyyssyyyyyy....", "......ywwywwyyy.....",
  ];
  const bowserBody = [
    "..wwggyyyyygg.......", ".wgggggysssygyy.....", ".ggwgggysssykyyy....", ".wgggggysssykyyy....",
    "..ggwggyssswwyy....", "..wggggyyyyyy.......",
  ];
  const bowser = {
    walk1: [...bowserHead, ...bowserBody, "...yyyyy..yyyyy.....", "..yyyyyy..yyyyyy....", "..wwww....wwww......", "....................", "....................", "...................."],
    walk2: [...bowserHead, ...bowserBody, "....yyyyyyyyy.......", ".....yyyyyyy........", "....wwwwww..........", "....................", "....................", "...................."],
    jump: ["...............yy...", ".........rrr..yyyy..", ".....ww.rrrr.wwkyy..", ".....wyoyyyoywyyy...", "......yywywyyyyy....", ".....yykykyyyy......", ".....yyyyyyyyyy.....", ".....yyyssyyyyyy....", "......ywwywwyyy.....", "..wwggyyyyygg.......", ".wgggggysssygy......", ".ggwgggysssyky......", ".wgggggysssyky......", "..ggwggyyyyyy.......", "..wggggyyyyyy.......", "..yyyyy....yyyyy....", ".wwww........wwww...", "....................", "....................", "...................."],
  };
  const yoshiHead = [
    "........gggg........", ".......gwwwwg.......", "......ggwkwkwgg.....", ".....rggwwwwggggg...",
    ".....rgggggggggggg..", "......gggggggggggg..", "......gwwwwwwwwgg...", ".....rgwwwwwww......",
  ];
  const yoshiBody = [
    ".....rgggwwgg.......", "....rrgggwwwgg......", "...gggrrgwwwggg.....", "..gggggrgwwwggg.....", ".ggg..gggwwwgg......", "......ggggwgg.......",
  ];
  const yoshi = {
    walk1: [...yoshiHead, ...yoshiBody, "......ggg..ggg......", ".....oooo..oooo.....", "....ooooo..ooooo....", "....................", "....................", "...................."],
    walk2: [...yoshiHead, ...yoshiBody, ".......ggggg........", ".......oooo.........", "......ooooooo.......", "....................", "....................", "...................."],
    jump: ["...............gg...", "........gggg..gggg..", ".......gwwwwg.gggg..", "......ggwkwkwgggg...", ".....rggwwwwggggg...", ".....rgggggggggggg..", "......gggggggggggg..", "......gwwwwwwwwgg...", ".....rgwwwwwww......", ".....rgggwwgg.......", "....rrgggwwwgg......", "...gggrrgwwwggg.....", "..gggggrgwwwgg......", ".ggg..gggwwwgg......", ".....gggggggggg.....", "....oooo...oooo.....", "...ooooo...ooooo....", "....................", "....................", "...................."],
  };
  const toadHead = [
    ".....wwwwww.....", "...wwwrrrrwww...", "..wwwwrrrrwwww..", ".rrwwwrrrrwwwrr.",
    ".rrwwwwwwwwwwrr.", ".wwwwwwwwwwwwww.", "..wwwsssssswww..", "....ssksksss....", "....ssssssss....", ".....sswwss.....",
  ];
  const toad = {
    walk1: [...toadHead, "...ssbbwbbss....", "..sssbbwbbsss...", "....wwwwwwww....", "....www..www....", "...hhhh..hhhh...", "..hhhhh..hhhhh.."],
    walk2: [...toadHead, "...ssbbwbbss....", "..sssbbwbbsss...", "....wwwwwwww....", ".....wwwww......", ".....hhhh.......", "....hhhhhh......"],
    jump: ["............ss..", ".....wwwwww.sss.", "...wwwrrrrwwsss.", "..wwwwrrrrwwss..", ".rrwwwrrrrwwwrr.", ".rrwwwwwwwwwwrr.", ".wwwwwwwwwwwwww.", "..wwwsssssswww..", "....ssksksss....", "....ssssssss....", ".....sswwss.....", "..ssbbwbbsss....", ".sssbbwbbs......", "...wwwwwwwww....", "..hhhh...hhhh...", ".hhhhh...hhhhh.."],
  };
  const characters = [
    { id: "mario", name: "Mario", palette: plumberPalette, poses: mario, width: 16 },
    { id: "luigi", name: "Luigi", palette: { ...plumberPalette, r: "#28b94e", b: "#214eae", h: "#57321f" }, poses: luigi, width: 16 },
    { id: "wario", name: "Wario", palette: { ...plumberPalette, b: "#8435b6", y: "#ffd530", h: "#39202b", q: "#245c2c", p: "#ff97a9" }, poses: wario, width: 18 },
    { id: "waluigi", name: "Waluigi", palette: { ...plumberPalette, r: "#8846ce", b: "#242337", h: "#39202b", o: "#e37a22", p: "#ef9baf" }, poses: waluigi, width: 16 },
    { id: "bowser", name: "Bowser", palette: { r: "#e9432b", w: "#fff5d6", y: "#f3b632", o: "#dd7822", g: "#248c4b", s: "#ffe4a2", k: "#382b27" }, poses: bowser, width: 20 },
    { id: "yoshi", name: "Yoshi", palette: { g: "#45bd4e", w: "#fff9e7", r: "#e63b3c", o: "#ef7029", k: "#23352e" }, poses: yoshi, width: 20 },
    { id: "toad", name: "Toad", palette: plumberPalette, poses: toad, width: 16 },
  ];
  const list = Object.freeze(characters.map(({ id, name }) => Object.freeze({ id, name })));

  function pick() { return list[Math.floor(Math.random() * list.length)].id; }

  function sprite(id = "mario") {
    const character = characters.find(item => item.id === id) || characters[0];
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${character.width} ${character.poses.walk1.length}`);
    svg.setAttribute("preserveAspectRatio", "xMidYMax meet");
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("data-character", character.id);
    for (const [name, rows] of Object.entries(character.poses)) {
      const group = document.createElementNS(svg.namespaceURI, "g");
      group.setAttribute("class", `mario-pose mario-pose-${name}`);
      for (const [color, fill] of Object.entries(character.palette)) {
        const path = document.createElementNS(svg.namespaceURI, "path");
        const pixels = [];
        rows.forEach((row, y) => [...row].forEach((pixel, x) => {
          if (pixel === color) pixels.push(`M${x} ${y}h1v1h-1z`);
        }));
        path.setAttribute("d", pixels.join(""));
        path.setAttribute("fill", fill);
        group.append(path);
      }
      svg.append(group);
    }
    return svg;
  }

  return Object.freeze({ list, pick, sprite });
})();
