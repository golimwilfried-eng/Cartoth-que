const fs = require('fs');
const path = require('path');

const iconSvg192 = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">
  <rect width="192" height="192" rx="32" fill="#047857"/>
  <path d="M96 40 L140 96 L96 152 L52 96 Z" fill="white" opacity="0.9"/>
  <circle cx="96" cy="96" r="20" fill="#047857"/>
  <text x="96" y="170" text-anchor="middle" font-family="Arial" font-size="16" font-weight="bold" fill="white">K</text>
</svg>`;

const iconSvg512 = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="80" fill="#047857"/>
  <path d="M256 100 L370 256 L256 412 L142 256 Z" fill="white" opacity="0.9"/>
  <circle cx="256" cy="256" r="50" fill="#047857"/>
  <text x="256" y="450" text-anchor="middle" font-family="Arial" font-size="40" font-weight="bold" fill="white">K</text>
</svg>`;

fs.writeFileSync(path.join(__dirname, '..', 'public', 'icon-192.svg'), iconSvg192);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'icon-512.svg'), iconSvg512);

const manifestPath = path.join(__dirname, '..', 'public', 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
manifest.icons = [
  { src: "/icon-192.svg", sizes: "192x192", type: "image/svg+xml", purpose: "any maskable" },
  { src: "/icon-512.svg", sizes: "512x512", type: "image/svg+xml", purpose: "any maskable" },
  { src: "/icon-512.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }
];
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log('Icons generated');
