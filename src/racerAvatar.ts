const PALETTES = [
    ["#00aeef", "#75e4ff"],
    ["#73ddff", "#d8fbff"],
    ["#ffb84d", "#ffe2a8"],
    ["#bd8cff", "#e7d2ff"],
    ["#ff6685", "#ffc0cd"],
    ["#69e7bd", "#c2ffeb"],
];

function identityHash(name: string): number {
    let hash = 2166136261;
    for (const character of name.toUpperCase()) {
        hash ^= character.charCodeAt(0);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function getDesign(name: string) {
    const hash = identityHash(name || "RACER");
    const palette = PALETTES[hash % PALETTES.length];
    return {
        hash,
        accent: palette[0],
        highlight: palette[1],
        visorShift: ((hash >>> 5) % 9) - 4,
        crestWidth: 17 + ((hash >>> 9) % 6),
        sideMark: (hash >>> 14) % 3,
    };
}

export function getRacerAvatarPalette(name: string): { accent: string; highlight: string } {
    const design = getDesign(name);
    return { accent: design.accent, highlight: design.highlight };
}

export function createRacerAvatarSvg(name: string): string {
    const design = getDesign(name);
    const visorX = 48 + design.visorShift;
    const crestLeft = 48 - design.crestWidth;
    const crestRight = 48 + design.crestWidth;
    const sideMark = design.sideMark === 0
        ? "<path d=\"M18 54h9l5 8h-9zM78 54h-9l-5 8h9z\" fill=\"#e9f8ff\" opacity=\".88\"/>"
        : design.sideMark === 1
            ? "<path d=\"M18 60h14M78 60H64\" stroke=\"#e9f8ff\" stroke-width=\"3\" stroke-linecap=\"round\"/>"
            : "<circle cx=\"24\" cy=\"59\" r=\"3\" fill=\"#e9f8ff\"/><circle cx=\"72\" cy=\"59\" r=\"3\" fill=\"#e9f8ff\"/>";

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="helmet" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${design.highlight}"/><stop offset="1" stop-color="${design.accent}"/></linearGradient></defs><path d="M48 3 87 25v46L48 93 9 71V25z" fill="#091727" stroke="${design.accent}" stroke-width="3"/><path d="M48 12 78 29v34L48 83 18 63V29z" fill="#102a40"/><path d="M${crestLeft} 24Q48 16 ${crestRight} 24l12 11-4 30Q48 78 30 65l-4-30z" fill="url(#helmet)" stroke="#e8fbff" stroke-opacity=".86" stroke-width="2"/><path d="M29 40Q48 32 67 40l-3 15Q48 62 32 55z" fill="#071321" stroke="${design.highlight}" stroke-width="2"/><path d="M${visorX - 11} 45h17" stroke="${design.accent}" stroke-width="3" stroke-linecap="round"/><path d="M48 26v8m-11 30 11 8 11-8" fill="none" stroke="#e8fbff" stroke-opacity=".9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>${sideMark}<path d="M15 27 25 33m56-6-10 6M22 72l9 5m43-5-9 5" stroke="${design.highlight}" stroke-opacity=".8" stroke-width="2"/></svg>`;
}

export function createRacerAvatarDataUrl(name: string): string {
    return `data:image/svg+xml,${encodeURIComponent(createRacerAvatarSvg(name))}`;
}

export function renderRacerAvatar(
    ctx: CanvasRenderingContext2D,
    name: string,
    x: number,
    y: number,
    size: number
): void {
    const design = getDesign(name);
    const scale = size / 96;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.moveTo(48, 3);
    ctx.lineTo(87, 25);
    ctx.lineTo(87, 71);
    ctx.lineTo(48, 93);
    ctx.lineTo(9, 71);
    ctx.lineTo(9, 25);
    ctx.closePath();
    ctx.fillStyle = "#091727";
    ctx.fill();
    ctx.strokeStyle = design.accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(48, 12);
    ctx.lineTo(78, 29);
    ctx.lineTo(78, 63);
    ctx.lineTo(48, 83);
    ctx.lineTo(18, 63);
    ctx.lineTo(18, 29);
    ctx.closePath();
    ctx.fillStyle = "#102a40";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(48 - design.crestWidth, 24);
    ctx.quadraticCurveTo(48, 16, 48 + design.crestWidth, 24);
    ctx.lineTo(60, 35);
    ctx.lineTo(56, 65);
    ctx.quadraticCurveTo(48, 78, 30, 65);
    ctx.lineTo(26, 35);
    ctx.closePath();
    const helmet = ctx.createLinearGradient(26, 20, 66, 72);
    helmet.addColorStop(0, design.highlight);
    helmet.addColorStop(1, design.accent);
    ctx.fillStyle = helmet;
    ctx.fill();
    ctx.strokeStyle = "rgba(232, 251, 255, 0.86)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(29, 40);
    ctx.quadraticCurveTo(48, 32, 67, 40);
    ctx.lineTo(64, 55);
    ctx.quadraticCurveTo(48, 62, 32, 55);
    ctx.closePath();
    ctx.fillStyle = "#071321";
    ctx.fill();
    ctx.strokeStyle = design.highlight;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(48 + design.visorShift - 11, 45);
    ctx.lineTo(48 + design.visorShift + 6, 45);
    ctx.strokeStyle = design.accent;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
}