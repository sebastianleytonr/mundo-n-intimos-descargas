"use strict";

// Dibujos locales compartidos por las variantes Smash.
window.SmashCharacterBases = (() => {
  const link = (() => {
  const palette = { g: "#31974a", d: "#145e36", s: "#ffd0a0", h: "#e7b347", b: "#72462d", w: "#fff8d8", k: "#233629", c: "#62c6ee" };
  const head = [
    "........................", "..........ggggg.........", ".......gggggggggg.......", ".....ggggggggggggg......",
    "....ggggggggggggggg.....", ".....ggggghhhhhhhh......", ".......ghhsssshss.......", ".......hssswksssss......",
    "......ssssswwsssss......", ".......hsssssssss.......", "........hsssssss........",
  ];
  const poses = {
    walk1: [...head, ".......gggggggg.........", "......gggggbgggss.......", ".....ggggggbgggsss......", ".....gggggggggg.........", "......ggggggggg.........", "......bbbbbbbbb.........", ".......ggggggg..........", ".......sss.sss..........", ".......sss.sss..........", "......bbbb.bbbb.........", ".....bbbbb.bbbbb........", "........................", "........................"],
    walk2: [...head, ".......gggggggg.........", "......gggggbgggss.......", ".....ggggggbgggsss......", ".....gggggggggg.........", "......ggggggggg.........", "......bbbbbbbbb.........", ".......ggggggg..........", "........sssss...........", ".........sss............", "........bbbb............", ".......bbbbbb...........", "........................", "........................"],
    slash: [...head, ".......gggggggg.........", "......gggggbgggsssss....", ".....ggggggbgggssssss...", ".....gggggggggg.........", "......ggggggggg.........", "......bbbbbbbbb.........", "......ggggggggg.........", ".....ssss...ssss........", ".....sss.....sss........", "....bbbb.....bbbb.......", "...bbbbb.....bbbbb......", "........................", "........................"],
  };
  function svgNode(tag, attributes = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }
  function sprite() {
    const svg = svgNode("svg", { viewBox: "0 0 24 24", "shape-rendering": "crispEdges" });
    for (const [name, rows] of Object.entries(poses)) {
      const group = svgNode("g", { class: `link-pose link-pose-${name}` });
      for (const [color, fill] of Object.entries(palette)) {
        const pixels = [];
        rows.forEach((row, y) => [...row].forEach((pixel, x) => { if (pixel === color) pixels.push(`M${x} ${y}h1v1h-1z`); }));
        group.append(svgNode("path", { fill, d: pixels.join("") }));
      }
      svg.append(group);
    }
    // Escudo hyliano y espada, separados para que el filo recorra el cuadro.
    svg.append(svgNode("path", { d: "M5 12H10V17L7.5 19L5 17Z", fill: "#2b56a1", stroke: "#d4e8f2", "stroke-width": ".7" }));
    svg.append(svgNode("path", { d: "M6 14H9M7.5 13V17M6 16L7.5 15L9 16", stroke: "#e9c04f", "stroke-width": ".6", fill: "none" }));
    const sword = svgNode("g", { class: "link-sword" });
    sword.append(svgNode("path", { d: "M18 13L18 2L19 0L20 2V13Z", fill: "#dcfaff", stroke: "#75c5ec", "stroke-width": ".5" }));
    sword.append(svgNode("path", { d: "M16 13H22V14H20V17H18V14H16Z", fill: "#6c67cd" }));
    sword.append(svgNode("path", { d: "M19 2V12", stroke: "#ffffff", "stroke-width": ".6" }));
    svg.append(sword);
    return svg;
  }

    return sprite;
  })();
  const zelda = (() => {
  const palette = { h: "#f4cd58", d: "#b67c25", s: "#ffdab4", w: "#fff4e1", p: "#b068c5", q: "#703a98", b: "#397ba4", g: "#70d7d2" };
  const head = [
    "................................", "............h...h...............", "...........hhhhhhh..............", "..........hhhbhdhhh.............",
    ".........hhhhhhhhhhh............", ".........hhhssssshhhh...........", "........hhhssssssshhhh..........", "........hhhssswbssshhh..........",
    "........hhhsssssssss............", "........hhhssssssssh............", "........hhhhsssssshh............", "........hhhhhssshhhh............",
  ];
  const skirt = [
    ".........wwppppww...............", "........wwwppppwww..............", "........wwpphhppww..............", ".......wwwpphhppwww.............",
    ".......wwwppppppwww.............", "......wwwwppppppwwww............", "......wwwwppgpppwwww............", ".....wwwwwppggppwwwww...........",
    ".....wwwwwppgpppwwwww...........", "....wwwwwwppppppwwwwww..........", "....wwwwwwpphhppwwwwww..........", "...hhhhhhhhhhhhhhhhhhhh.........",
  ];
  const poses = {
    walk1: [...head, ".........pppppppp...............", "........sspphhppss..............", ".......sssppppppsss.............", ".......sssppppppsss.............", ...skirt, "........ss....ss................", ".......ddd....ddd...............", "................................", "................................"],
    walk2: [...head, ".........pppppppp...............", "........sspphhppss..............", ".......sssppppppsss.............", ".......sssppppppsss.............", ...skirt, "..........ssss..................", ".........dddddd.................", "................................", "................................"],
    aim: [...head, ".........pppppppp...............", ".......ssspphhppssssssss........", ".......sssspppppssssssssss......", ".........ssppppp................", ...skirt, ".......sss.....sss..............", "......dddd.....dddd.............", "................................", "................................"],
  };
  function svgNode(tag, attributes = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }
  function sprite() {
    const svg = svgNode("svg", { viewBox: "0 0 32 32", "shape-rendering": "crispEdges" });
    for (const [name, rows] of Object.entries(poses)) {
      const group = svgNode("g", { class: `zelda-pose zelda-pose-${name}` });
      for (const [color, fill] of Object.entries(palette)) {
        const pixels = [];
        rows.forEach((row, y) => [...row].forEach((pixel, x) => { if (pixel === color) pixels.push(`M${x} ${y}h1v1h-1z`); }));
        group.append(svgNode("path", { fill, d: pixels.join("") }));
      }
      svg.append(group);
    }
    const bow = svgNode("g", { class: "zelda-bow", "shape-rendering": "geometricPrecision" });
    bow.append(svgNode("path", { d: "M24 7Q33 16 24 25", fill: "none", stroke: "#ffc954", "stroke-width": "1.4" }));
    bow.append(svgNode("path", { d: "M24 7L19 16L24 25", fill: "none", stroke: "#fff4c7", "stroke-width": ".5", class: "zelda-bow-string" }));
    bow.append(svgNode("path", { d: "M18 16H31M28 14L31 16L28 18M18 15L20 16L18 17", fill: "none", stroke: "#fff9d0", "stroke-width": ".7", class: "zelda-nocked-arrow" }));
    svg.append(bow);
    return svg;
  }

    return sprite;
  })();
  const bowser = (() => {
  function svgNode(tag, attributes = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }
  function sprite() {
    const svg = RevealCharacters.sprite("bowser");
    const mouth = svgNode("g", { class: "bowser-fire-mouth" });
    mouth.append(svgNode("path", { d: "M11 7H17V10H11Z", fill: "#39221f" }));
    mouth.append(svgNode("path", { d: "M12 9H17V10H12Z", fill: "#ef6537" }));
    mouth.append(svgNode("path", { d: "M11 7H13V8H11ZM14 7H16V8H14Z", fill: "#fff5d6" }));
    svg.append(mouth);
    return svg;
  }

    return sprite;
  })();
  return Object.freeze({ link, zelda, bowser });
})();
