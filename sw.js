/* Aether Reliquary — Lightweight Offline PWA Service Worker (v1.9.10 • v70) */
const CACHE_NAME = 'aether-reliquary-shell-v70';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/tailwind.min.css',
  './css/style.css',
  './js/data.js',
  './js/modesData.js',
  './js/battleEngine.js',
  './js/economy.js',
  './js/balanceLab.js',
  './js/soundFx.js',
  './js/modesUi.js',
  './js/campaignMap.js',
  './js/battleVfx.js',
  './js/app.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/backdrops/boss_pyroclast_caldera.webp',
  './assets/backdrops/boss_leviathan_trench.webp',
  './assets/backdrops/boss_aethel_nyx_reliquary.webp',
  './assets/backdrops/realm_tempest_citadel.webp',
  './assets/backdrops/hub_reliquary_sanctum.webp',
  './assets/backdrops/sanctuary_dragon_vault.webp',
  './assets/backdrops/summon_monolith_altar.webp',
  './assets/backdrops/title_reliquary_vault.webp',
  './assets/backdrops/chapter_1.webp',
  './assets/backdrops/chapter_2.webp',
  './assets/backdrops/chapter_3.webp',
  './assets/backdrops/chapter_4.webp',
  './assets/ui/banner_summon_standard.webp',
  './assets/ui/banner_summon_apex.webp',
  './assets/ui/banner_spire.webp',
  './assets/ui/banner_worldboss.webp',
  './assets/ui/banner_pyroclast_trial.webp',
  './assets/ui/banner_arena.webp',
  './assets/ui/banner_sanctuary.webp',
  './assets/ui/crest_victory.webp',
  './assets/ui/crest_defeat.webp',
  './assets/ui/crest_aether_pact.webp',
  './assets/ui/frame_corner_brass.svg',
  './assets/ui/frame_corner_dragon.svg',
  './assets/ui/divider_brass_diamond.svg',
  './assets/ui/divider_dragon_crest.svg',
  './assets/ui/shrine_arch_runes.svg',
  './assets/ui/texture_obsidian_grain.svg',
  './assets/ui/hud_pill_filigree.svg',
  './assets/ui/tex_volcanic_basalt.webp',
  './assets/ui/tex_header_basalt_veins.webp',
  './assets/ui/tex_rail_runic_stone.webp',
  './assets/ui/crest_dragon_emblem.webp',
  './assets/ui/title_reliquary_artifact.webp',
  './assets/ui/crest_vs_swords.webp',
  './assets/ui/chest_tier_bronze.webp',
  './assets/ui/chest_tier_epic.webp',
  './assets/ui/chest_tier_grand.webp',
  './assets/ui/frame_corner_forged.svg',
  './assets/ui/btn_gold_wings.svg',
  './assets/ui/relics/relic_fury.webp',
  './assets/ui/relics/relic_bastion.webp',
  './assets/ui/relics/relic_zephyr.webp',
  './assets/ui/relics/relic_vitality.webp',
  './assets/ui/relics/relic_vampiric.webp',
  './assets/ui/relics/relic_surge.webp',
  './assets/ui/relics/relic_aegis.webp',
  './assets/ui/relics/relic_ruin.webp',
  './assets/sfx/click.mp3',
  './assets/sfx/whoosh.mp3',
  './assets/sfx/hit_light.mp3',
  './assets/sfx/hit_crit.mp3',
  './assets/sfx/ult_cast.mp3',
  './assets/sfx/slash.mp3',
  './assets/sfx/explosion.mp3',
  './assets/sfx/heal.mp3',
  './assets/sfx/shield.mp3',
  './assets/sfx/victory.mp3',
  './assets/sfx/defeat.mp3',
  './assets/sfx/summon_reveal.mp3',
  './assets/sfx/ui_tab_stone.mp3',
  './assets/sfx/ui_socket_latch.mp3',
  './assets/sfx/ui_rune_chime.mp3',
  './assets/sfx/ui_modal_close.mp3',
  './assets/sfx/ui_fight_engage.mp3',
  './assets/bgm/menu.mp3',
  './assets/bgm/battle.mp3',
  './assets/bgm/boss.mp3',
  './assets/sprites/nature_tank_sylvaroth.webp',
  './assets/sprites/water_controller_thalassor.webp',
  './assets/sprites/shadow_striker_noctyss.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          CORE_ASSETS.map((url) =>
            fetch(new Request(url, { cache: 'reload' }))
              .then((res) => (res && res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for HTML/JS/CSS so local dev & updates show immediately, cache fallback when offline
  const isCodeOrHtml =
    req.mode === 'navigate' ||
    /\.(html|js|css|json)$/i.test(url.pathname);

  if (isCodeOrHtml) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Cache-first for static image assets (sprites, backdrops, icons)
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
