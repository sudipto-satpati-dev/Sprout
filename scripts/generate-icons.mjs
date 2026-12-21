import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const ICONS_OUT = resolve(ROOT, 'public/icons');
const EMPTY_STATES_OUT = resolve(ROOT, 'public/empty-states');
const ACHIEVEMENTS_OUT = resolve(ROOT, 'public/achievements');

mkdirSync(ICONS_OUT, { recursive: true });
mkdirSync(EMPTY_STATES_OUT, { recursive: true });
mkdirSync(ACHIEVEMENTS_OUT, { recursive: true });

const COPY_MAPPINGS = [
  // Logo & brand icons
  ['assets/public/logo/app-icon.png', 'public/icons/app-icon.png'],
  ['assets/public/logo/app-icon-dark-theme.png', 'public/icons/app-icon-dark.png'],
  ['assets/public/logo/favicon-sprout.png', 'public/icons/favicon-sprout.png'],
  [
    'assets/public/logo/sprout-horizontal-logo.png',
    'public/icons/sprout-horizontal-logo.png',
  ],
  [
    'assets/public/logo/sprout-notofocation-icon.png',
    'public/icons/sprout-notification-icon.png',
  ],
  [
    'assets/public/logo/sprout-statusbar-icon.png',
    'public/icons/sprout-statusbar-icon.png',
  ],
  ['assets/brand/sprout-splash-screen-bg.png', 'public/icons/sprout-splash-screen.png'],
  // Empty states
  ['assets/public/empty-states/empty-pantry.png', 'public/empty-states/empty-pantry.png'],
  [
    'assets/public/empty-states/groups-and-friends.png',
    'public/empty-states/groups-and-friends.png',
  ],
  [
    'assets/public/empty-states/no-meals-logged.png',
    'public/empty-states/no-meals-logged.png',
  ],
  [
    'assets/public/empty-states/no-workouts-yet.png',
    'public/empty-states/no-workouts-yet.png',
  ],
  ['assets/public/empty-states/offline.png', 'public/empty-states/offline.png'],
  ['assets/public/empty-states/water.png', 'public/empty-states/water.png'],
  // Achievement badges
  [
    'assets/public/acheivement-badges/100-workout.png',
    'public/achievements/100-workout.png',
  ],
  [
    'assets/public/acheivement-badges/30-day-streak.png',
    'public/achievements/30-day-streak.png',
  ],
  [
    'assets/public/acheivement-badges/7-day-streak.png',
    'public/achievements/7-day-streak.png',
  ],
  ['assets/public/acheivement-badges/chef-hat.png', 'public/achievements/chef-hat.png'],
  [
    'assets/public/acheivement-badges/first-workout-dumbell.png',
    'public/achievements/first-workout-dumbbell.png',
  ],
  [
    'assets/public/acheivement-badges/group-champ.png',
    'public/achievements/group-champ.png',
  ],
  [
    'assets/public/acheivement-badges/hydration-hero.png',
    'public/achievements/hydration-hero.png',
  ],
  [
    'assets/public/acheivement-badges/new-personal-trophy.png',
    'public/achievements/new-personal-trophy.png',
  ],
];

for (const [srcRel, destRel] of COPY_MAPPINGS) {
  copyFileSync(resolve(ROOT, srcRel), resolve(ROOT, destRel));
}

/**
 * Builds an ICO container wrapping PNG-encoded images (supported by all modern browsers).
 */
function buildPngIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(entries.length, 4);

  const dirSize = entries.length * 16;
  let offset = 6 + dirSize;
  const directories = [];

  for (const { size, data } of entries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(size === 256 ? 0 : size, 0);
    dir.writeUInt8(size === 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2); // palette count
    dir.writeUInt8(0, 3); // reserved
    dir.writeUInt16LE(1, 4); // color planes
    dir.writeUInt16LE(32, 6); // bits per pixel
    dir.writeUInt32LE(data.length, 8);
    dir.writeUInt32LE(offset, 12);
    offset += data.length;
    directories.push(dir);
  }

  return Buffer.concat([header, ...directories, ...entries.map((e) => e.data)]);
}

const appIconSrc = resolve(ROOT, 'assets/public/logo/app-icon.png');
const faviconSrc = resolve(ROOT, 'assets/public/logo/favicon-sprout.png');
const logoSrc = resolve(ROOT, 'assets/public/logo/sprout-logo.png');

// Trim excess transparent padding from sprout-logo.png into a crisp 512x512 public asset
const trimmedLogoBuffer = await sharp(logoSrc)
  .trim()
  .resize(464, 464, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .extend({
    top: 24,
    bottom: 24,
    left: 24,
    right: 24,
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png()
  .toBuffer();

writeFileSync(resolve(ICONS_OUT, 'sprout-logo.png'), trimmedLogoBuffer);

// Standard PWA & Apple Touch icons
await sharp(appIconSrc)
  .resize(192, 192)
  .png()
  .toFile(resolve(ICONS_OUT, 'icon-192x192.png'));
await sharp(appIconSrc)
  .resize(512, 512)
  .png()
  .toFile(resolve(ICONS_OUT, 'icon-512x512.png'));
await sharp(appIconSrc)
  .resize(180, 180)
  .png()
  .toFile(resolve(ICONS_OUT, 'apple-touch-icon.png'));

// Maskable 512x512: white background with core emblem inside central ~60% safe zone
const innerMaskBuffer = await sharp(trimmedLogoBuffer)
  .resize(320, 320, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 512,
    height: 512,
    channels: 4,
    background: { r: 255, g: 255, b: 255, alpha: 1 },
  },
})
  .composite([{ input: innerMaskBuffer, gravity: 'center' }])
  .png()
  .toFile(resolve(ICONS_OUT, 'icon-maskable-512x512.png'));

// iOS PWA launch splash screens from assets/brand/sprout-splash-screen-bg.png
const SPLASH_OUT = resolve(ROOT, 'public/splash');
mkdirSync(SPLASH_OUT, { recursive: true });
const splashSrc = resolve(ROOT, 'assets/brand/sprout-splash-screen-bg.png');
const IOS_SPLASH_SIZES = [
  { name: 'iphone-1290x2796.png', width: 1290, height: 2796 },
  { name: 'iphone-1179x2556.png', width: 1179, height: 2556 },
  { name: 'iphone-1170x2532.png', width: 1170, height: 2532 },
  { name: 'iphone-1125x2436.png', width: 1125, height: 2436 },
  { name: 'iphone-828x1792.png', width: 828, height: 1792 },
  { name: 'iphone-750x1334.png', width: 750, height: 1334 },
];

for (const spec of IOS_SPLASH_SIZES) {
  await sharp(splashSrc)
    .resize(spec.width, spec.height, { fit: 'cover', position: 'center' })
    .png()
    .toFile(resolve(SPLASH_OUT, spec.name));
}

// Favicons (16, 32, and .ico)
const fav16 = await sharp(faviconSrc).resize(16, 16).png().toBuffer();
const fav32 = await sharp(faviconSrc).resize(32, 32).png().toBuffer();

writeFileSync(resolve(ICONS_OUT, 'favicon-16x16.png'), fav16);
writeFileSync(resolve(ICONS_OUT, 'favicon-32x32.png'), fav32);

const icoBuffer = buildPngIco([
  { size: 16, data: fav16 },
  { size: 32, data: fav32 },
]);
writeFileSync(resolve(ICONS_OUT, 'favicon.ico'), icoBuffer);
writeFileSync(resolve(ROOT, 'public/favicon.ico'), icoBuffer);

console.log('Generated PWA icons and copied normalized assets successfully.');
