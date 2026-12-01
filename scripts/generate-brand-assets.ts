import sharp from "sharp";

const LOGO_SOURCE = "imgs/logo.jpeg";
const LOGO_PUBLIC = "public/photos/lohan-logo.png";
const HERO_SOURCE = "public/photos/hero-lohan.jpeg";
const OG_OUTPUT = "public/og-card-v2.jpg";
const SURFACE = { r: 10, g: 10, b: 10, alpha: 1 };
const ACCENT = "#E022B7";
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const BLACK_THRESHOLD = 25;
const FAVICON_SIZES = [16, 32, 180, 192, 512] as const;

async function loadInvertedLogoPng(): Promise<Buffer> {
  return sharp(LOGO_SOURCE).negate({ alpha: false }).png().toBuffer();
}

async function removeNearBlackBackground(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

    if (luminance <= BLACK_THRESHOLD) {
      data[i + 3] = 0;
    } else if (luminance < 128) {
      data[i + 3] = Math.round(((luminance - BLACK_THRESHOLD) / (128 - BLACK_THRESHOLD)) * 255);
    } else {
      data[i + 3] = 255;
    }
  }

  return sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
}

function ogTypeOverlaySvg(): Buffer {
  // Matches hero stage-glow / stage-glow-strong + radial wash.
  const svg = `
<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="wash" cx="70%" cy="20%" r="55%">
      <stop offset="0%" stop-color="rgb(224,34,183)" stop-opacity="0.22"/>
      <stop offset="60%" stop-color="rgb(224,34,183)" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="rgb(10,10,10)" stop-opacity="0.1"/>
      <stop offset="45%" stop-color="rgb(10,10,10)" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="rgb(10,10,10)" stop-opacity="0.9"/>
    </linearGradient>
    <filter id="roleGlow" x="-40%" y="-80%" width="180%" height="260%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <filter id="titleGlow" x="-20%" y="-40%" width="140%" height="200%">
      <feFlood flood-color="${ACCENT}" flood-opacity="0.85" result="color"/>
      <feComposite in="color" in2="SourceAlpha" operator="in" result="glowSrc"/>
      <feGaussianBlur in="glowSrc" stdDeviation="3" result="soft"/>
      <feGaussianBlur in="glowSrc" stdDeviation="10" result="wide"/>
      <feMerge>
        <feMergeNode in="wide"/>
        <feMergeNode in="soft"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>
  <rect width="100%" height="100%" fill="url(#wash)"/>
  <rect width="100%" height="100%" fill="url(#scrim)"/>
  <text
    x="64"
    y="498"
    fill="${ACCENT}"
    font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
    font-size="26"
    font-weight="600"
    letter-spacing="6"
    filter="url(#roleGlow)"
  >CANTOR</text>
  <text
    x="64"
    y="574"
    fill="#F5F5F5"
    font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
    font-size="78"
    font-weight="700"
    letter-spacing="2"
    filter="url(#titleGlow)"
  >LOHAN MORAES</text>
</svg>`;

  return Buffer.from(svg);
}

async function heroOgBackground(): Promise<Buffer> {
  const meta = await sharp(HERO_SOURCE).metadata();
  const srcW = meta.width ?? 1023;
  const srcH = meta.height ?? 1537;
  const targetRatio = OG_WIDTH / OG_HEIGHT;

  const cropH = Math.round(srcW / targetRatio);
  const top = Math.round(srcH * 0.1);
  const extractHeight = Math.min(cropH, srcH - top);

  return sharp(HERO_SOURCE)
    .extract({ left: 0, top, width: srcW, height: extractHeight })
    .resize(OG_WIDTH, OG_HEIGHT, { fit: "fill" })
    .modulate({ brightness: 1.05, saturation: 1.08 })
    .png()
    .toBuffer();
}

async function heroOgImage(transparentLogo: Buffer) {
  const background = await heroOgBackground();

  const logoMeta = await sharp(transparentLogo).metadata();
  const logoWidth = logoMeta.width ?? 684;
  const logoHeight = logoMeta.height ?? 365;
  const targetLogoWidth = 240;
  const scale = targetLogoWidth / logoWidth;
  const logo = await sharp(transparentLogo)
    .resize(Math.round(logoWidth * scale), Math.round(logoHeight * scale))
    .png()
    .toBuffer();

  return sharp(background)
    .composite([
      { input: ogTypeOverlaySvg(), top: 0, left: 0 },
      { input: logo, top: 36, left: 64 },
    ])
    .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: "4:4:4" });
}

async function guitarFaviconSquare(transparentLogo: Buffer, size: number): Promise<Buffer> {
  const mark = await sharp(transparentLogo)
    .resize(Math.round(size * 0.88), Math.round(size * 0.88), {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const wash = Buffer.from(`
<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="wash" cx="50%" cy="48%" r="52%">
      <stop offset="0%" stop-color="${ACCENT}" stop-opacity="0.28"/>
      <stop offset="70%" stop-color="${ACCENT}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="rgb(10,10,10)"/>
  <rect width="100%" height="100%" fill="url(#wash)"/>
</svg>`);

  return sharp(wash)
    .composite([{ input: mark, gravity: "center" }])
    .png()
    .toBuffer();
}

async function main() {
  const invertedLogo = await loadInvertedLogoPng();
  const transparentLogo = await removeNearBlackBackground(invertedLogo);
  await sharp(transparentLogo).toFile(LOGO_PUBLIC);

  const ogBuffer = await (await heroOgImage(transparentLogo)).toBuffer();
  await sharp(ogBuffer).toFile(OG_OUTPUT);

  const squareBuffer = await guitarFaviconSquare(transparentLogo, 512);

  for (const size of FAVICON_SIZES) {
    const out =
      size === 180
        ? "public/apple-touch-icon.png"
        : size === 32
          ? "public/favicon.png"
          : `public/favicon-${size}x${size}.png`;
    await sharp(squareBuffer).resize(size, size).png().toFile(out);
  }

  // Multi-size ICO for legacy tab/bookmark requests at /favicon.ico
  await sharp(squareBuffer).resize(32, 32).toFile("public/favicon.ico");

  console.log(
    `Generated public/photos/lohan-logo.png (transparent), favicons (16/32/180/192/512 + ico), ${OG_OUTPUT}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  throw error;
});
