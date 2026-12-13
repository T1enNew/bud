#!/usr/bin/env node
/**
 * Updates deployment URLs across Vercel rewrites, sitemap, robots.txt, and
 * nginx configs so the repo points to your own backend and frontend domains.
 *
 * Usage:
 *   node scripts/configure-deploy.mjs --api https://sprouty-api.onrender.com --web https://my-sprouty.vercel.app
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
function getArg(flag) {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1].trim().replace(/\/$/, '') : null;
}

const apiUrl = getArg('--api');
const webUrl = getArg('--web');

if (!apiUrl && !webUrl) {
  console.error('Usage: node scripts/configure-deploy.mjs --api https://<your-api-host> [--web https://<your-web-host>]');
  process.exit(1);
}

const root = resolve(import.meta.dirname, '..');

function updateVercelJson(relPath, targetApi) {
  const full = resolve(root, relPath);
  const cfg = JSON.parse(readFileSync(full, 'utf8'));
  cfg.rewrites = (cfg.rewrites || []).map((rule) => {
    if (rule.source === '/api/:path*') {
      return { ...rule, destination: `${targetApi}/api/:path*` };
    }
    if (rule.source === '/uploads/:path*') {
      return { ...rule, destination: `${targetApi}/uploads/:path*` };
    }
    return rule;
  });
  writeFileSync(full, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  console.log(`Updated ${relPath} -> ${targetApi}`);
}

if (apiUrl) {
  new URL(apiUrl); // validate
  updateVercelJson('vercel.json', apiUrl);
  updateVercelJson('frontend/vercel.json', apiUrl);
}

if (webUrl) {
  const parsedWeb = new URL(webUrl);
  const routes = [
    { path: '/', freq: 'weekly', priority: '1.0' },
    { path: '/shop', freq: 'daily', priority: '0.9' },
    { path: '/workshop', freq: 'weekly', priority: '0.85' },
    { path: '/about', freq: 'monthly', priority: '0.7' },
    { path: '/ai', freq: 'monthly', priority: '0.8' },
    { path: '/faq', freq: 'monthly', priority: '0.75' },
    { path: '/contact', freq: 'monthly', priority: '0.7' },
    { path: '/returns', freq: 'monthly', priority: '0.6' },
    { path: '/privacy', freq: 'yearly', priority: '0.6' },
  ];
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...routes.map((r) => `  <url><loc>${parsedWeb.origin}${r.path}</loc><changefreq>${r.freq}</changefreq><priority>${r.priority}</priority></url>`),
    '</urlset>',
    '',
  ].join('\n');
  writeFileSync(resolve(root, 'frontend/public/sitemap.xml'), sitemap, 'utf8');
  console.log(`Updated frontend/public/sitemap.xml -> ${parsedWeb.origin}`);

  const robots = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /employee',
    'Disallow: /api/',
    '',
    `Sitemap: ${parsedWeb.origin}/sitemap.xml`,
    '',
  ].join('\n');
  writeFileSync(resolve(root, 'frontend/public/robots.txt'), robots, 'utf8');
  console.log(`Updated frontend/public/robots.txt -> ${parsedWeb.origin}`);
}

console.log('Done! Commit and push to trigger Vercel redeploy.');
