import sharp from "sharp";

const LOGO_SOURCE = "imgs/logo.jpeg";
const LOGO_PUBLIC = "public/photos/lohan-logo.png";
const HERO_SOURCE = "public/photos/hero-lohan.jpeg";
const SURFACE = { r: 10, g: 10, b: 10, alpha: 1 };
const ACCENT = "#E022B7";
const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const BLACK_THRESHOLD = 25;
const FAVICON_SIZE = 192;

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
  const svg = `
<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="rgb(10,10,10)" stop-opacity="0.08"/>
      <stop offset="40%" stop-color="rgb(10,10,10)" stop-opacity="0.2"/>
      <stop offset="72%" stop-color="rgb(10,10,10)" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="rgb(10,10,10)" stop-opacity="0.92"/>
    </linearGradient>
    <linearGradient id="side" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="rgb(10,10,10)" stop-opacity="0.45"/>
      <stop offset="42%" stop-color="rgb(10,10,10)" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="rgb(10,10,10)" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#scrim)"/>
  <rect width="100%" height="100%" fill="url(#side)"/>
  <text
    x="64"
    y="500"
    fill="${ACCENT}"
    font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
    font-size="24"
    font-weight="600"
    letter-spacing="7"
  >CANTOR</text>
  <text
    x="64"
    y="572"
    fill="#F5F5F5"
    font-family="Helvetica Neue, Helvetica, Arial, sans-serif"
    font-size="72"
    font-weight="700"
    letter-spacing="3"
  >LOHAN MORAES</text>
</svg>`;

  return Buffer.from(svg);
}

async function heroOgBackground(): Promise<Buffer> {
  const meta = await sharp(HERO_SOURCE).metadata();
  const srcW = meta.width ?? 1023;
  const srcH = meta.height ?? 1537;
  const targetRatio = OG_WIDTH / OG_HEIGHT;

  // Landscape window over the upper torso, slightly below the crown so face sits higher.
  const cropH = Math.round(srcW / targetRatio);
  const top = Math.round(srcH * 0.08);
  const extractHeight = Math.min(cropH, srcH - top);

  return sharp(HERO_SOURCE)
    .extract({ left: 0, top, width: srcW, height: extractHeight })
    .resize(OG_WIDTH, OG_HEIGHT, { fit: "fill" })
    .png()
    .toBuffer();
}

async function heroOgImage(transparentLogo: Buffer) {
  const background = await heroOgBackground();

  const logoMeta = await sharp(transparentLogo).metadata();
  const logoWidth = logoMeta.width ?? 684;
  const logoHeight = logoMeta.height ?? 365;
  const targetLogoWidth = 200;
  const scale = targetLogoWidth / logoWidth;
  const logo = await sharp(transparentLogo)
    .resize(Math.round(logoWidth * scale), Math.round(logoHeight * scale))
    .png()
    .toBuffer();

  return sharp(background)
    .composite([
      { input: ogTypeOverlaySvg(), top: 0, left: 0 },
      { input: logo, top: 40, left: 64 },
    ])
    .jpeg({ quality: 90, mozjpeg: true });
}

async function main() {
  const invertedLogo = await loadInvertedLogoPng();
  const transparentLogo = await removeNearBlackBackground(invertedLogo);
  await sharp(transparentLogo).toFile(LOGO_PUBLIC);

  const meta = await sharp(invertedLogo).metadata();
  const width = meta.width ?? 300;
  const height = meta.height ?? 168;

  const ogBuffer = await (await heroOgImage(transparentLogo)).toBuffer();
  await sharp(ogBuffer).toFile("public/og-image.jpg");

  async function logoOnSquare(size: number, paddingRatio = 0.04) {
    const inner = size * (1 - paddingRatio * 2);
    const scale = Math.min(inner / width, inner / height);
    const resized = await sharp(invertedLogo)
      .resize(Math.round(width * scale), Math.round(height * scale))
      .png()
      .toBuffer();

    return sharp({
      create: { width: size, height: size, channels: 4, background: SURFACE },
    }).composite([{ input: resized, gravity: "center" }]);
  }

  const iconBase = 512;
  const squareBuffer = await (await logoOnSquare(iconBase)).png().toBuffer();

  await sharp(squareBuffer).resize(FAVICON_SIZE, FAVICON_SIZE).png().toFile("public/favicon.png");
  await sharp(squareBuffer).resize(180, 180).png().toFile("public/apple-touch-icon.png");

  console.log(
    "Generated public/photos/lohan-logo.png (transparent), public/favicon.png, public/apple-touch-icon.png, public/og-image.jpg",
  );
}

main().catch((error: unknown) => {
  console.error(error);
  throw error;
});
