// 16x16 pixel window as an XPM2 bitmap: closed (wait), one sash open (short), or both sashes open (open).

import type { Sky, Verdict } from "./advice.ts";

export const ART_SIZE = 16;

const SKIES: Record<Sky, { sky: string; detail: string }> = {
  clear: { sky: "#2B78FF", detail: "#FFD23F" },
  cloudy: { sky: "#567091", detail: "#CED8E6" },
  night: { sky: "#0B1B54", detail: "#FFF0A6" },
  night_cloudy: { sky: "#15203E", detail: "#4C587A" },
  rain: { sky: "#2C3E57", detail: "#7EC0FF" },
  snow: { sky: "#425063", detail: "#FFFFFF" },
  storm: { sky: "#24193D", detail: "#FFE23A" },
  fog: { sky: "#66707D", detail: "#AAB2BC" },
  haze: { sky: "#73633A", detail: "#B89D5C" },
  hot: { sky: "#F27D24", detail: "#FFE25A" },
};

const FRAME = "#E6DFCE";
const SASH = "#ACA28D";
const SILL = "#B8AE98";

// Detail pixels [x, y] placed inside the 12x13 interior (x 2..13, y 1..13) to stay clear of sashes.
const DETAILS: Record<Sky, readonly (readonly [number, number])[]> = {
  clear: [
    [6, 3], [7, 3], [5, 4], [6, 4], [7, 4], [8, 4], [5, 5], [6, 5], [7, 5], [8, 5], [6, 6], [7, 6],
  ],
  cloudy: [
    [5, 4], [6, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 9], [9, 9], [7, 10], [8, 10], [9, 10], [10, 10],
  ],
  night: [
    [8, 3], [9, 3], [7, 4], [8, 4], [7, 5], [8, 5], [8, 6], [9, 6],
    [5, 3], [10, 9], [5, 11],
  ],
  night_cloudy: [
    [5, 4], [6, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 10], [9, 10], [10, 10], [9, 9],
  ],
  rain: [
    [4, 2], [3, 3], [10, 2], [9, 3], [6, 5], [5, 6], [12, 5], [11, 6],
    [4, 9], [3, 10], [10, 9], [9, 10], [6, 12], [11, 12],
  ],
  snow: [
    [4, 2], [10, 3], [6, 5], [12, 5], [3, 9], [9, 9], [5, 12], [11, 12],
  ],
  storm: [
    [9, 2], [8, 3], [7, 4], [6, 5], [7, 5], [8, 5], [7, 6], [6, 7], [5, 8],
  ],
  fog: [
    [3, 4], [4, 4], [5, 4], [6, 4], [9, 4], [10, 4], [11, 4], [12, 4],
    [4, 9], [5, 9], [6, 9], [9, 9], [10, 9], [11, 9],
    [3, 12], [4, 12], [5, 12], [10, 12], [11, 12], [12, 12],
  ],
  haze: [
    [4, 3], [10, 4], [6, 6], [11, 8], [4, 10], [9, 11], [6, 12],
  ],
  hot: [
    [10, 2], [11, 2], [9, 3], [10, 3], [11, 3], [12, 3], [9, 4], [10, 4], [11, 4], [12, 4], [10, 5], [11, 5],
    [3, 10], [4, 10], [5, 10], [10, 11], [11, 11], [12, 11],
  ],
};

type Pixel = "." | "F" | "W" | "L" | "S" | "D";

function fill(g: Pixel[][], x0: number, y0: number, x1: number, y1: number, p: Pixel): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) g[y][x] = p;
  }
}

export function windowXpm(verdict: Verdict, sky: Sky): string {
  const g: Pixel[][] = Array.from({ length: ART_SIZE }, () => Array.from({ length: ART_SIZE }, () => "."));

  // Outer frame (x 1..14, y 0..14) + full-width sill (y 15).
  fill(g, 1, 0, 14, 14, "F");
  fill(g, 0, 15, 15, 15, "L");
  // Sky opening (x 2..13, y 1..13).
  fill(g, 2, 1, 13, 13, "S");
  for (const [x, y] of DETAILS[sky]) {
    if (x >= 2 && x <= 13 && y >= 1 && y <= 13) g[y][x] = "D";
  }

  if (verdict === "wait") {
    // Closed four-pane window.
    fill(g, 7, 1, 8, 13, "F");
    fill(g, 2, 7, 13, 7, "F");
  } else if (verdict === "short") {
    // Right sash closed, left sash swung open in perspective.
    fill(g, 8, 1, 8, 13, "F");
    fill(g, 8, 7, 13, 7, "F");
    fill(g, 2, 1, 2, 13, "W");
    fill(g, 3, 2, 3, 12, "W");
  } else {
    // Both sashes swung wide open.
    fill(g, 2, 1, 2, 13, "W");
    fill(g, 3, 2, 3, 12, "W");
    fill(g, 13, 1, 13, 13, "W");
    fill(g, 12, 2, 12, 12, "W");
  }

  const { sky: skyHex, detail: detailHex } = SKIES[sky];
  const lines = [
    "! XPM2",
    `${ART_SIZE} ${ART_SIZE} 6 1`,
    ". c #000000",
    `F c ${FRAME}`,
    `W c ${SASH}`,
    `L c ${SILL}`,
    `S c ${skyHex}`,
    `D c ${detailHex}`,
  ];
  for (const row of g) lines.push(row.join(""));
  return lines.join("\n");
}
