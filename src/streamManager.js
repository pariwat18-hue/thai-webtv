const fs = require('fs');
const path = require('path');
const { THAI_CHANNELS_SEED } = require('./thaiChannelsSeed');

const IPTV_TH_URL = 'https://iptv-org.github.io/iptv/countries/th.m3u';
const CACHE_DIR = path.join(__dirname, '..', 'data');
const CACHE_FILE = path.join(CACHE_DIR, 'channels-cache.json');

const CATEGORY_MAP = {
  news: 'ข่าวสาร',
  entertainment: 'บันเทิง',
  sports: 'กีฬา',
  kids: 'เด็ก',
  music: 'ดนตรี',
  documentary: 'สารคดี',
  education: 'การศึกษา',
  religious: 'ศาสนา',
  general: 'ทั่วไป'
};

class StreamManager {
  constructor() {
    this.channels = [];
    this.lastSyncAt = null;
    this.syncError = null;
    this.youtubeCache = new Map(); // handle -> { live, videoId, embedUrl, checkedAt }
    this.isSyncing = false;
  }

  normalize(str) {
    return (str || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
  }

  mapCategory(groupTitle) {
    if (!groupTitle) return 'ทั่วไป';
    const lower = groupTitle.toLowerCase();
    for (const [key, label] of Object.entries(CATEGORY_MAP)) {
      if (lower.includes(key)) return label;
    }
    return 'ทั่วไป';
  }

  parseM3U(m3uText) {
    const lines = m3uText.split(/\r?\n/);
    const entries = [];
    let currentMeta = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith('#EXTINF:')) {
        const tvgIdMatch = line.match(/tvg-id="([^"]*)"/i);
        const tvgLogoMatch = line.match(/tvg-logo="([^"]*)"/i);
        const groupMatch = line.match(/group-title="([^"]*)"/i);
        const commaIdx = line.lastIndexOf(',');
        const name = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Unknown Channel';

        currentMeta = {
          tvgId: tvgIdMatch ? tvgIdMatch[1] : '',
          logo: tvgLogoMatch ? tvgLogoMatch[1] : '',
          group: groupMatch ? groupMatch[1] : '',
          name: name.replace(/\s*\(\d+p\)\s*/gi, '').replace(/\s*\[.*?\]\s*/g, '').trim()
        };
      } else if (!line.startsWith('#') && currentMeta) {
        if (/^https?:\/\//i.test(line)) {
          entries.push({ ...currentMeta, url: line });
        }
        currentMeta = null;
      }
    }
    return entries;
  }

  buildChannelList(m3uEntries) {
    // Deep-clone seed channels
    const seedList = THAI_CHANNELS_SEED.map((ch) => ({
      ...ch,
      logo: ch.logo || '',
      hlsStreams: [...(ch.hlsStreams || [])],
      status: 'unknown',
      sourceType: 'hybrid'
    }));

    const unmatched = [];

    for (const entry of m3uEntries) {
      const normName = this.normalize(entry.name);
      const normId = this.normalize(entry.tvgId);

      let matchedSeed = null;
      for (const seed of seedList) {
        const hit = seed.keywords.some((kw) => {
          const nkw = this.normalize(kw);
          return normName.includes(nkw) || normId.includes(nkw);
        });
        if (hit) {
          matchedSeed = seed;
          break;
        }
      }

      if (matchedSeed) {
        if (!matchedSeed.hlsStreams.includes(entry.url)) {
          matchedSeed.hlsStreams.push(entry.url);
        }
        if (!matchedSeed.logo && entry.logo) {
          matchedSeed.logo = entry.logo;
        }
      } else {
        unmatched.push(entry);
      }
    }

    // Group unmatched entries by normalized name so backup streams stay together
    const extraMap = new Map();
    let extraNum = 101;
    for (const entry of unmatched) {
      const key = this.normalize(entry.name) || entry.url;
      if (!extraMap.has(key)) {
        extraMap.set(key, {
          id: `ext-${key.slice(0, 24)}-${extraNum}`,
          number: String(extraNum++),
          name: entry.name,
          shortName: entry.name.slice(0, 18),
          category: this.mapCategory(entry.group),
          logo: entry.logo || '',
          youtubeHandle: null,
          hlsStreams: [entry.url],
          status: 'unknown',
          sourceType: 'hls'
        });
      } else {
        const existing = extraMap.get(key);
        if (!existing.hlsStreams.includes(entry.url)) {
          existing.hlsStreams.push(entry.url);
        }
        if (!existing.logo && entry.logo) {
          existing.logo = entry.logo;
        }
      }
    }

    return [...seedList, ...Array.from(extraMap.values())];
  }

  loadFromCache() {
    try {
      if (fs.existsSync(CACHE_FILE)) {
        const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
        if (Array.isArray(raw.channels) && raw.channels.length > 0) {
          this.channels = raw.channels;
          this.lastSyncAt = raw.lastSyncAt || null;
          return true;
        }
      }
    } catch (err) {
      console.warn('[StreamManager] Failed to load cache:', err.message);
    }
    return false;
  }

  saveToCache() {
    try {
      if (!fs.existsSync(CACHE_DIR)) {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
      }
      fs.writeFileSync(
        CACHE_FILE,
        JSON.stringify({ lastSyncAt: this.lastSyncAt, channels: this.channels }, null, 2),
        'utf8'
      );
    } catch (err) {
      console.warn('[StreamManager] Failed to save cache:', err.message);
    }
  }

  async sync() {
    if (this.isSyncing) return this.channels;
    this.isSyncing = true;
    this.syncError = null;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const resp = await fetch(IPTV_TH_URL, {
        signal: controller.signal,
        headers: { 'User-Agent': 'ThaiWebTV/1.0' }
      });
      clearTimeout(timer);

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} fetching playlist`);
      }

      const text = await resp.text();
      const entries = this.parseM3U(text);
      this.channels = this.buildChannelList(entries);
      this.lastSyncAt = new Date().toISOString();
      this.saveToCache();
      console.log(`[StreamManager] Synced ${this.channels.length} channels (${entries.length} M3U streams)`);
    } catch (err) {
      this.syncError = err.message;
      console.warn('[StreamManager] Sync failed:', err.message);
      if (this.channels.length === 0) {
        if (!this.loadFromCache()) {
          this.channels = this.buildChannelList([]);
        }
      }
    } finally {
      this.isSyncing = false;
    }

    return this.channels;
  }

  async checkQuickHealth(channelsToCheck = 18) {
    const subset = this.channels.slice(0, channelsToCheck);
    await Promise.all(
      subset.map(async (ch) => {
        if (!ch.hlsStreams || ch.hlsStreams.length === 0) {
          ch.status = ch.youtubeHandle ? 'youtube-only' : 'offline';
          return;
        }
        for (const url of ch.hlsStreams.slice(0, 2)) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 4000);
            const r = await fetch(url, {
              method: 'GET',
              signal: controller.signal,
              headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            clearTimeout(timer);
            if (r.ok) {
              ch.status = 'online';
              return;
            }
          } catch {
            // Try next stream
          }
        }
        ch.status = ch.youtubeHandle ? 'fallback' : 'offline';
      })
    );
  }

  async resolveYouTubeLive(handle) {
    if (!handle) return { live: false };

    const cached = this.youtubeCache.get(handle);
    if (cached && Date.now() - cached.checkedAt < 5 * 60 * 1000) {
      return cached;
    }

    try {
      const cleanHandle = handle.startsWith('@') ? handle : `@${handle}`;
      const url = `https://www.youtube.com/${cleanHandle}/live`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8'
        }
      });
      clearTimeout(timer);

      const html = await resp.text();
      const isLive = /"isLive"\s*:\s*true/.test(html);
      const canonicalMatch = html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})"/);
      const videoIdMatch = html.match(/"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/);
      const videoId = canonicalMatch ? canonicalMatch[1] : videoIdMatch ? videoIdMatch[1] : null;

      if (isLive && videoId) {
        const result = {
          live: true,
          videoId,
          embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`,
          checkedAt: Date.now()
        };
        this.youtubeCache.set(handle, result);
        return result;
      }
    } catch (err) {
      console.warn(`[StreamManager] YouTube live resolve failed for ${handle}:`, err.message);
    }

    const fallbackResult = { live: false, checkedAt: Date.now() };
    this.youtubeCache.set(handle, fallbackResult);
    return fallbackResult;
  }

  getChannels() {
    return this.channels;
  }

  getChannelById(id) {
    return this.channels.find((c) => c.id === id) || null;
  }

  async _fetchYouTubeSearch(query, liveOnly = false) {
    const q = String(query || '').trim();
    if (!q) return [];

    const spParam = liveOnly ? '&sp=EgJAAQ%3D%3D' : '';
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}${spParam}&gl=TH&hl=th`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);

    try {
      const resp = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8'
        }
      });
      clearTimeout(timer);
      const html = await resp.text();
      const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
      if (!match) return [];

      const data = JSON.parse(match[1]);
      const sections =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

      const results = [];
      for (const sec of sections) {
        const items = sec?.itemSectionRenderer?.contents || [];
        for (const item of items) {
          const v = item.videoRenderer;
          if (!v || !v.videoId) continue;

          const title = v.title?.runs?.map((r) => r.text).join('') || 'YouTube Video';
          const channel = v.ownerText?.runs?.[0]?.text || '';
          const duration = v.lengthText?.simpleText || '';
          const isLive = Boolean(
            v.badges?.some((b) => b.metadataBadgeRenderer?.style === 'BADGE_STYLE_TYPE_LIVE_NOW') ||
              v.thumbnailOverlays?.some((o) => o.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE') ||
              !duration
          );
          const thumbnail =
            v.thumbnail?.thumbnails?.[v.thumbnail.thumbnails.length - 1]?.url ||
            `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;

          results.push({
            videoId: v.videoId,
            title,
            channel,
            duration: isLive ? 'LIVE' : duration,
            isLive,
            thumbnail,
            embedUrl: `https://www.youtube.com/embed/${v.videoId}?autoplay=1&rel=0&modestbranding=1`
          });

          if (results.length >= 20) return results;
        }
      }
      return results;
    } catch (err) {
      clearTimeout(timer);
      console.warn('[StreamManager] YouTube search failed:', err.message);
      return [];
    }
  }

  async searchYouTube(query, liveOnly = false, thQuery = '') {
    const q = String(query || '').trim();
    const thq = String(thQuery || '').trim();
    if (!q && !thq) return [];

    const hasDual = Boolean(thq && q && thq !== q);
    const [thResults, mainResults] = hasDual
      ? await Promise.all([
          this._fetchYouTubeSearch(thq, liveOnly),
          this._fetchYouTubeSearch(q, liveOnly)
        ])
      : [[], await this._fetchYouTubeSearch(q || thq, liveOnly)];

    const seen = new Set();
    const merged = [];
    for (const item of [...thResults, ...mainResults]) {
      if (seen.has(item.videoId)) continue;
      seen.add(item.videoId);
      merged.push(item);
    }

    const thaiRegex = /[\u0E00-\u0E7F]/;
    const thaiItems = [];
    const intlItems = [];
    for (const item of merged) {
      if (thaiRegex.test(item.title) || thaiRegex.test(item.channel)) {
        thaiItems.push({ ...item, region: 'TH' });
      } else {
        intlItems.push({ ...item, region: 'INTL' });
      }
    }

    return [...thaiItems, ...intlItems].slice(0, 24);
  }
}

module.exports = { StreamManager };
