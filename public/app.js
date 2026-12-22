const state = {
  channels: [],
  filteredChannels: [],
  activeCategory: 'ทั้งหมด',
  searchQuery: '',
  currentChannel: null,
  currentSourceMode: 'auto', // 'hls-direct' | 'hls-proxy' | 'youtube'
  hlsIndex: 0,
  hlsInstance: null,
  volume: 80,
  muted: false,
  roomId: null,
  peer: null,
  peerConnections: new Set(),
  dockTimer: null,
  osdTimer: null,
  hoveringDock: false
};

// DOM elements
const els = {
  video: document.getElementById('tv-video'),
  youtube: document.getElementById('tv-youtube'),
  playerStage: document.getElementById('player-stage'),
  overlay: document.getElementById('player-overlay'),
  overlaySpinner: document.getElementById('overlay-spinner'),
  overlayMsg: document.getElementById('overlay-message'),
  overlayOfficialBtn: document.getElementById('overlay-official-btn'),
  osdNumber: document.getElementById('osd-number'),
  osdName: document.getElementById('osd-name'),
  osdSource: document.getElementById('osd-source'),
  dockChNum: document.getElementById('dock-ch-num'),
  dockChName: document.getElementById('dock-ch-name'),
  dockSourceBadge: document.getElementById('dock-source-badge'),
  dockStrip: document.getElementById('dock-channel-strip'),
  fullscreenDock: document.getElementById('fullscreen-dock'),
  channelList: document.getElementById('channel-list'),
  searchInput: document.getElementById('channel-search'),
  categoryTabs: document.getElementById('category-tabs'),
  syncStatus: document.getElementById('sync-status'),
  btnSync: document.getElementById('btn-sync'),
  btnQr: document.getElementById('btn-qr'),
  remoteBadge: document.getElementById('remote-badge'),
  qrModal: document.getElementById('qr-modal'),
  qrBackdrop: document.getElementById('qr-backdrop'),
  qrClose: document.getElementById('qr-close'),
  qrImage: document.getElementById('qr-image'),
  roomCode: document.getElementById('room-code'),
  remoteLink: document.getElementById('remote-link'),
  qrConnectedText: document.getElementById('qr-connected-text'),
  volumeSlider: document.getElementById('volume-slider'),
  dockVolume: document.getElementById('dock-volume'),
  btnMute: document.getElementById('btn-mute'),
  dockMute: document.getElementById('dock-mute'),
  modeTv: document.getElementById('mode-tv'),
  modeYt: document.getElementById('mode-yt'),
  tvPanel: document.getElementById('tv-panel'),
  ytPanel: document.getElementById('yt-panel'),
  ytSearchForm: document.getElementById('yt-search-form'),
  ytSearchInput: document.getElementById('yt-search-input'),
  ytLiveOnly: document.getElementById('yt-live-only'),
  ytPresetCats: document.getElementById('yt-preset-cats'),
  ytResults: document.getElementById('yt-results')
};

function getOrCreateRoomId() {
  let id = sessionStorage.getItem('webtv_room_id');
  if (!id) {
    id = Math.random().toString(36).substring(2, 8).toUpperCase();
    sessionStorage.setItem('webtv_room_id', id);
  }
  return id;
}

function showOverlay(msg, { loading = true, officialUrl = null } = {}) {
  els.overlayMsg.textContent = msg;
  els.overlaySpinner.classList.toggle('hidden', !loading);
  if (officialUrl) {
    els.overlayOfficialBtn.href = officialUrl;
    els.overlayOfficialBtn.classList.remove('hidden');
  } else {
    els.overlayOfficialBtn.classList.add('hidden');
  }
  els.overlay.classList.remove('hidden');
}

function hideOverlay() {
  els.overlay.classList.add('hidden');
}

function flashOsd() {
  els.playerStage.classList.add('osd-active');
  clearTimeout(state.osdTimer);
  state.osdTimer = setTimeout(() => {
    els.playerStage.classList.remove('osd-active');
  }, 4000);
}

function updateVolumeUI() {
  const icon = state.muted || state.volume === 0 ? '🔇' : state.volume < 50 ? '🔉' : '🔊';
  els.btnMute.textContent = icon;
  els.dockMute.textContent = icon;
  els.volumeSlider.value = state.volume;
  els.dockVolume.value = state.volume;
  els.video.volume = state.volume / 100;
  els.video.muted = state.muted;
}

function setSourceLabel(label) {
  els.osdSource.textContent = label;
  els.dockSourceBadge.textContent = label;
}

function destroyHls() {
  if (state.hlsInstance) {
    state.hlsInstance.destroy();
    state.hlsInstance = null;
  }
  els.video.removeAttribute('src');
  els.video.load();
}

function showVideoMode() {
  els.youtube.classList.add('hidden');
  els.youtube.src = '';
  els.video.classList.remove('hidden');
}

function showYoutubeMode(embedUrl) {
  destroyHls();
  els.video.classList.add('hidden');
  els.youtube.classList.remove('hidden');
  els.youtube.src = embedUrl;
}

async function tryYouTubeFallback(channel, { keepCurrentIfOffline = false } = {}) {
  if (!channel.youtubeHandle) {
    if (keepCurrentIfOffline) {
      setSourceLabel('ไม่มี YouTube Live — ใช้สตรีมเดิม');
      flashOsd();
    } else {
      showOverlay(`ไม่พบสตรีมสาธารณะสำหรับ ${channel.shortName}`, {
        loading: false,
        officialUrl: channel.officialWatchUrl || null
      });
    }
    return false;
  }

  if (keepCurrentIfOffline) {
    setSourceLabel('กำลังเช็ก YouTube Live...');
    flashOsd();
  } else {
    showOverlay(`กำลังดึง YouTube Live ทางการ (${channel.shortName})...`);
  }

  try {
    const resp = await fetch(`/api/youtube-live?handle=${encodeURIComponent(channel.youtubeHandle)}`);
    const data = await resp.json();
    if (!state.currentChannel || state.currentChannel.id !== channel.id) return false;
    if (data.live && data.embedUrl) {
      state.currentSourceMode = 'youtube';
      setSourceLabel('YouTube Live ทางการ');
      showYoutubeMode(data.embedUrl);
      hideOverlay();
      flashOsd();
      return true;
    }
  } catch {
    // ignore
  }

  if (keepCurrentIfOffline) {
    setSourceLabel('ช่องนี้ไม่ได้ไลฟ์บน YouTube (ใช้สตรีมเดิม)');
    flashOsd();
    hideOverlay();
  } else {
    showOverlay(`สตรีมสาธารณะของ ${channel.shortName} ออฟไลน์อยู่ในขณะนี้`, {
      loading: false,
      officialUrl: channel.officialWatchUrl || null
    });
  }
  return false;
}

function playHlsUrl(url, useProxy, channel, streamIndex) {
  const playUrl = useProxy ? `/api/proxy?url=${encodeURIComponent(url)}` : url;
  showVideoMode();
  destroyHls();

  state.currentSourceMode = useProxy ? 'hls-proxy' : 'hls-direct';
  setSourceLabel(useProxy ? 'HLS อัตโนมัติ (Proxy)' : 'HLS อัตโนมัติ');
  showOverlay(`กำลังเชื่อมต่อ ${channel.shortName}...`);

  if (window.Hls && Hls.isSupported()) {
    const hls = new Hls({
      enableWorker: true,
      lowLatencyMode: true,
      manifestLoadingTimeOut: 9000,
      levelLoadingTimeOut: 9000
    });
    state.hlsInstance = hls;

    hls.loadSource(playUrl);
    hls.attachMedia(els.video);

    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      hideOverlay();
      els.video.play().catch(() => {});
    });

    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal) return;
      // Ignore if user already switched channels or switched to YouTube
      if (state.hlsInstance !== hls) return;
      if (!state.currentChannel || state.currentChannel.id !== channel.id) return;
      if (state.currentSourceMode === 'youtube') return;

      if (!useProxy) {
        // Retry via built-in CORS proxy
        playHlsUrl(url, true, channel, streamIndex);
      } else if (streamIndex + 1 < channel.hlsStreams.length) {
        // Try next backup HLS stream
        state.hlsIndex = streamIndex + 1;
        playHlsUrl(channel.hlsStreams[state.hlsIndex], false, channel, state.hlsIndex);
      } else {
        // All HLS failed -> fall back to official YouTube Live
        tryYouTubeFallback(channel);
      }
    });
  } else if (els.video.canPlayType('application/vnd.apple.mpegurl')) {
    els.video.src = playUrl;
    els.video.onloadedmetadata = () => {
      hideOverlay();
      els.video.play().catch(() => {});
    };
    els.video.onerror = () => {
      if (!useProxy) {
        playHlsUrl(url, true, channel, streamIndex);
      } else {
        tryYouTubeFallback(channel);
      }
    };
  } else {
    tryYouTubeFallback(channel);
  }
}

async function selectChannel(channelId) {
  const channel = state.channels.find((c) => c.id === channelId);
  if (!channel) return;

  state.currentChannel = channel;
  state.hlsIndex = 0;

  els.osdNumber.textContent = channel.number;
  els.osdName.textContent = channel.name;
  els.dockChNum.textContent = channel.number;
  els.dockChName.textContent = channel.shortName;
  flashOsd();
  renderChannelLists();
  broadcastTvState();

  if (channel.hlsStreams && channel.hlsStreams.length > 0) {
    playHlsUrl(channel.hlsStreams[0], false, channel, 0);
  } else {
    await tryYouTubeFallback(channel);
  }
}

async function switchSourceManual() {
  const ch = state.currentChannel;
  if (!ch) return;

  if (state.currentSourceMode !== 'youtube' && ch.youtubeHandle) {
    const switched = await tryYouTubeFallback(ch, { keepCurrentIfOffline: true });
    if (!switched && ch.hlsStreams && ch.hlsStreams.length > 1) {
      state.hlsIndex = (state.hlsIndex + 1) % ch.hlsStreams.length;
      playHlsUrl(ch.hlsStreams[state.hlsIndex], false, ch, state.hlsIndex);
    }
  } else if (ch.hlsStreams && ch.hlsStreams.length > 0) {
    state.hlsIndex = (state.hlsIndex + 1) % ch.hlsStreams.length;
    playHlsUrl(ch.hlsStreams[state.hlsIndex], false, ch, state.hlsIndex);
  } else if (ch.youtubeHandle) {
    await tryYouTubeFallback(ch, { keepCurrentIfOffline: false });
  }
}

function stepChannel(delta) {
  const list = state.filteredChannels.length > 0 ? state.filteredChannels : state.channels;
  if (list.length === 0) return;
  const idx = state.currentChannel ? list.findIndex((c) => c.id === state.currentChannel.id) : -1;
  const nextIdx = (idx + delta + list.length) % list.length;
  selectChannel(list[nextIdx].id);
}

function applyFilters() {
  const q = state.searchQuery.trim().toLowerCase();
  state.filteredChannels = state.channels.filter((ch) => {
    const catOk = state.activeCategory === 'ทั้งหมด' || ch.category === state.activeCategory;
    const qOk =
      !q ||
      ch.name.toLowerCase().includes(q) ||
      ch.shortName.toLowerCase().includes(q) ||
      String(ch.number).includes(q);
    return catOk && qOk;
  });
  renderChannelLists();
}

function createLogoElement(ch, className) {
  const wrap = document.createElement('div');
  wrap.className = className;
  const fallbackText = ch.number && Number(ch.number) < 100 ? ch.number : ch.shortName.slice(0, 3);
  if (ch.logo) {
    const img = document.createElement('img');
    img.src = ch.logo;
    img.alt = ch.shortName;
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => {
      wrap.textContent = fallbackText;
    };
    wrap.appendChild(img);
  } else {
    wrap.textContent = fallbackText;
  }
  return wrap;
}

function renderChannelLists() {
  // 1. Sidebar list
  els.channelList.innerHTML = '';
  for (const ch of state.filteredChannels) {
    const btn = document.createElement('button');
    btn.className = `channel-item${state.currentChannel?.id === ch.id ? ' active' : ''}`;
    btn.onclick = () => selectChannel(ch.id);

    const num = document.createElement('span');
    num.className = 'ch-num';
    num.textContent = ch.number;

    const logo = createLogoElement(ch, 'ch-logo');

    const info = document.createElement('div');
    info.className = 'ch-info';
    const name = document.createElement('div');
    name.className = 'ch-name';
    name.textContent = ch.name;
    const sub = document.createElement('div');
    sub.className = 'ch-sub';
    sub.textContent = `${ch.category} • ${ch.hlsStreams?.length || 0} HLS${ch.youtubeHandle ? ' + YouTube' : ''}`;
    info.append(name, sub);

    const dot = document.createElement('span');
    dot.className = `status-dot ${ch.status || 'unknown'}`;
    dot.title = `สถานะ: ${ch.status}`;

    btn.append(num, logo, info, dot);
    els.channelList.appendChild(btn);
  }

  // 2. Fullscreen bottom dock strip (all channels)
  els.dockStrip.innerHTML = '';
  for (const ch of state.channels) {
    const card = document.createElement('button');
    card.className = `dock-channel-card${state.currentChannel?.id === ch.id ? ' active' : ''}`;
    card.onclick = () => selectChannel(ch.id);

    const logo = createLogoElement(ch, 'dock-card-logo');
    const info = document.createElement('div');
    info.className = 'dock-card-info';
    const num = document.createElement('div');
    num.className = 'dock-card-num';
    num.textContent = `ช่อง ${ch.number}`;
    const name = document.createElement('div');
    name.className = 'dock-card-name';
    name.textContent = ch.shortName;
    info.append(num, name);

    card.append(logo, info);
    els.dockStrip.appendChild(card);
  }
}

// Fullscreen & Mouse-Move Bottom Dock Behavior
function showFullscreenDockTemporarily() {
  if (!document.fullscreenElement) return;
  els.playerStage.classList.add('dock-visible');
  clearTimeout(state.dockTimer);
  state.dockTimer = setTimeout(() => {
    if (!state.hoveringDock) {
      els.playerStage.classList.remove('dock-visible');
    }
  }, 3500);
}

function toggleFullscreen() {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else {
    els.playerStage.requestFullscreen().catch(() => {});
  }
}

document.addEventListener('fullscreenchange', () => {
  const isFs = Boolean(document.fullscreenElement);
  els.playerStage.classList.toggle('is-fullscreen', isFs);
  if (isFs) {
    showFullscreenDockTemporarily();
  } else {
    els.playerStage.classList.remove('dock-visible');
    clearTimeout(state.dockTimer);
  }
});

els.playerStage.addEventListener('mousemove', showFullscreenDockTemporarily);
els.playerStage.addEventListener('touchstart', showFullscreenDockTemporarily, { passive: true });
els.fullscreenDock.addEventListener('mouseenter', () => {
  state.hoveringDock = true;
  clearTimeout(state.dockTimer);
});
els.fullscreenDock.addEventListener('mouseleave', () => {
  state.hoveringDock = false;
  showFullscreenDockTemporarily();
});

// QR Modal & WebSocket Remote Control
async function openQrModal() {
  els.qrModal.classList.remove('hidden');
  els.roomCode.textContent = state.roomId;
  try {
    let baseUrl = location.origin;
    if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
      const infoResp = await fetch('/api/server-info');
      const info = await infoResp.json();
      if (info.remoteBaseUrl) baseUrl = info.remoteBaseUrl;
    }
    const remoteUrl = `${baseUrl}/remote?room=${encodeURIComponent(state.roomId)}`;
    els.remoteLink.href = remoteUrl;
    els.remoteLink.textContent = remoteUrl;

    const qrResp = await fetch(`/api/qr?text=${encodeURIComponent(remoteUrl)}`);
    const qrData = await qrResp.json();
    if (qrData.dataUrl) {
      els.qrImage.src = qrData.dataUrl;
    }
  } catch (err) {
    els.remoteLink.textContent = 'ไม่สามารถสร้างลิงก์รีโมทได้';
  }
}

function closeQrModal() {
  els.qrModal.classList.add('hidden');
}

function updateRemoteCountUI() {
  const count = state.peerConnections.size;
  els.remoteBadge.textContent = String(count);
  els.remoteBadge.classList.toggle('hidden', count === 0);
  els.qrConnectedText.textContent =
    count > 0 ? `เชื่อมต่อรีโมทแล้ว ${count} เครื่อง` : 'ยังไม่มีรีโมทเชื่อมต่อ';
}

function getTvStatePayload() {
  return {
    currentChannelId: state.currentChannel?.id || null,
    currentTitle: state.currentChannel ? null : els.osdName.textContent,
    volume: state.volume,
    muted: state.muted
  };
}

function broadcastTvState() {
  const msg = { type: 'state', payload: getTvStatePayload() };
  for (const conn of state.peerConnections) {
    if (conn.open) {
      conn.send(msg);
    }
  }
}

function handleRemoteCommand(msg) {
  if (!msg || msg.type !== 'command') return;
  const { action, payload } = msg;
  if (action === 'setChannel' && payload?.channelId) {
    selectChannel(payload.channelId);
  } else if (action === 'nextChannel') {
    stepChannel(1);
  } else if (action === 'prevChannel') {
    stepChannel(-1);
  } else if (action === 'toggleMute') {
    state.muted = !state.muted;
    updateVolumeUI();
    broadcastTvState();
  } else if (action === 'setVolume' && typeof payload?.volume === 'number') {
    state.volume = Math.max(0, Math.min(100, payload.volume));
    state.muted = state.volume === 0;
    updateVolumeUI();
    broadcastTvState();
  } else if (action === 'switchSource') {
    switchSourceManual();
  } else if (action === 'playYoutube' && payload?.embedUrl) {
    playYouTubeSearchResult(payload);
  }
}

function connectPeerRemoteHost() {
  if (!window.Peer) return;
  const peerId = `thaiwebtv-${state.roomId}`;
  const peer = new Peer(peerId);
  state.peer = peer;

  peer.on('connection', (conn) => {
    conn.on('open', () => {
      state.peerConnections.add(conn);
      updateRemoteCountUI();
      conn.send({ type: 'state', payload: getTvStatePayload() });
    });

    conn.on('data', (data) => {
      handleRemoteCommand(data);
    });

    conn.on('close', () => {
      state.peerConnections.delete(conn);
      updateRemoteCountUI();
    });

    conn.on('error', () => {
      state.peerConnections.delete(conn);
      updateRemoteCountUI();
    });
  });

  peer.on('error', (err) => {
    if (err.type === 'unavailable-id') {
      // Regenerate roomId if collision occurred
      state.roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      sessionStorage.setItem('webtv_room_id', state.roomId);
      setTimeout(connectPeerRemoteHost, 500);
    }
  });
}

async function loadChannels(forceSync = false) {
  els.syncStatus.textContent = forceSync ? 'กำลังอัปเดตสตรีมล่าสุด...' : 'กำลังโหลดรายการช่อง...';
  const resp = await fetch(forceSync ? '/api/sync' : '/api/channels', {
    method: forceSync ? 'POST' : 'GET'
  });
  const data = await resp.json();
  state.channels = data.channels || [];
  const timeText = data.lastSyncAt
    ? new Date(data.lastSyncAt).toLocaleTimeString('th-TH')
    : '-';
  els.syncStatus.textContent = `พร้อมรับชม ${state.channels.length} ช่อง • ซิงค์ล่าสุด ${timeText}`;
  applyFilters();

  if (!state.currentChannel && state.channels.length > 0) {
    // Pick first channel that has an HLS stream or YouTube handle
    const firstValid = state.channels.find((c) => c.hlsStreams?.length > 0 || c.youtubeHandle) || state.channels[0];
    selectChannel(firstValid.id);
  }
}

// Event bindings
els.searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  applyFilters();
});

els.categoryTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('.cat-tab');
  if (!btn) return;
  document.querySelectorAll('.cat-tab').forEach((t) => t.classList.remove('active'));
  btn.classList.add('active');
  state.activeCategory = btn.dataset.cat;
  applyFilters();
});

document.getElementById('btn-prev').onclick = () => stepChannel(-1);
document.getElementById('btn-next').onclick = () => stepChannel(1);
document.getElementById('dock-prev').onclick = () => stepChannel(-1);
document.getElementById('dock-next').onclick = () => stepChannel(1);

function toggleMute() {
  state.muted = !state.muted;
  updateVolumeUI();
  broadcastTvState();
}

els.btnMute.onclick = toggleMute;
els.dockMute.onclick = toggleMute;

function onVolumeChange(e) {
  state.volume = Number(e.target.value);
  state.muted = state.volume === 0;
  updateVolumeUI();
  broadcastTvState();
}

els.volumeSlider.oninput = onVolumeChange;
els.dockVolume.oninput = onVolumeChange;

document.getElementById('btn-switch-source').onclick = switchSourceManual;
document.getElementById('dock-switch-source').onclick = switchSourceManual;
document.getElementById('btn-fullscreen').onclick = toggleFullscreen;
document.getElementById('dock-exit-fs').onclick = toggleFullscreen;
document.getElementById('dock-qr').onclick = openQrModal;

els.btnSync.onclick = () => loadChannels(true);
els.btnQr.onclick = openQrModal;
els.qrBackdrop.onclick = closeQrModal;
els.qrClose.onclick = closeQrModal;

// YouTube Search Panel
function setSidebarMode(mode) {
  const isYt = mode === 'yt';
  els.modeTv.classList.toggle('active', !isYt);
  els.modeYt.classList.toggle('active', isYt);
  els.tvPanel.classList.toggle('hidden', isYt);
  els.ytPanel.classList.toggle('hidden', !isYt);
}

function playYouTubeSearchResult(item) {
  state.currentChannel = null;
  state.currentSourceMode = 'youtube';
  els.osdNumber.textContent = 'YT';
  els.osdName.textContent = item.title;
  els.dockChNum.textContent = 'YT';
  els.dockChName.textContent = item.title;
  setSourceLabel(item.isLive ? 'YouTube Live (ค้นหา)' : 'YouTube (ค้นหา)');
  hideOverlay();
  showYoutubeMode(item.embedUrl);
  flashOsd();
  renderChannelLists();
  broadcastTvState();
}

async function runYouTubeSearch(query, thQuery = '') {
  const q = query.trim();
  const thq = thQuery.trim();
  if (!q && !thq) return;
  const liveOnly = els.ytLiveOnly.checked ? '1' : '0';
  els.ytResults.innerHTML = '<p class="yt-empty">กำลังค้นหาจาก YouTube...</p>';

  try {
    const resp = await fetch(
      `/api/youtube-search?q=${encodeURIComponent(q)}&thq=${encodeURIComponent(thq)}&live=${liveOnly}`
    );
    const data = await resp.json();
    const results = data.results || [];

    if (results.length === 0) {
      els.ytResults.innerHTML = '<p class="yt-empty">ไม่พบผลลัพธ์ ลองเปลี่ยนคำค้นหาหรือเอาเครื่องหมาย "เฉพาะไลฟ์สด" ออกครับ</p>';
      return;
    }

    els.ytResults.innerHTML = '';
    for (const item of results) {
      const card = document.createElement('button');
      card.className = 'yt-result-card';
      card.onclick = () => {
        document.querySelectorAll('.yt-result-card').forEach((c) => c.classList.remove('active'));
        card.classList.add('active');
        playYouTubeSearchResult(item);
      };

      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'yt-thumb-wrap';
      const img = document.createElement('img');
      img.src = item.thumbnail;
      img.alt = item.title;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer';
      const badge = document.createElement('span');
      badge.className = `yt-dur-badge${item.isLive ? ' live' : ''}`;
      badge.textContent = item.isLive ? '● LIVE' : item.duration || 'VIDEO';
      thumbWrap.append(img, badge);

      const info = document.createElement('div');
      info.className = 'yt-res-info';
      const title = document.createElement('div');
      title.className = 'yt-res-title';
      title.textContent = item.title;
      const ch = document.createElement('div');
      ch.className = 'yt-res-ch';
      const regionLabel = item.region === 'TH' ? '🇹🇭 ไทย' : '🌐 ต่างประเทศ';
      ch.textContent = `${regionLabel} • ${item.channel || 'YouTube'}`;
      info.append(title, ch);

      card.append(thumbWrap, info);
      els.ytResults.appendChild(card);
    }
  } catch {
    els.ytResults.innerHTML = '<p class="yt-empty">เกิดข้อผิดพลาดในการค้นหา กรุณาลองใหม่อีกครั้ง</p>';
  }
}

els.modeTv.onclick = () => setSidebarMode('tv');
els.modeYt.onclick = () => setSidebarMode('yt');
els.ytSearchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  document.querySelectorAll('.yt-preset-chip').forEach((c) => c.classList.remove('active'));
  runYouTubeSearch(els.ytSearchInput.value);
});

els.ytPresetCats.addEventListener('click', (e) => {
  const chip = e.target.closest('.yt-preset-chip');
  if (!chip) return;
  document.querySelectorAll('.yt-preset-chip').forEach((c) => c.classList.remove('active'));
  chip.classList.add('active');
  const query = chip.dataset.query || '';
  const thQuery = chip.dataset.thQuery || '';
  els.ytSearchInput.value = query;
  els.ytLiveOnly.checked = true;
  runYouTubeSearch(query, thQuery);
});

// Keyboard shortcuts for TV navigation
document.addEventListener('keydown', (e) => {
  if (document.activeElement === els.searchInput || document.activeElement === els.ytSearchInput) return;
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    stepChannel(-1);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    stepChannel(1);
  } else if (e.key.toLowerCase() === 'f') {
    toggleFullscreen();
  } else if (e.key.toLowerCase() === 'm') {
    toggleMute();
  }
});

// Init
state.roomId = getOrCreateRoomId();
updateVolumeUI();
connectPeerRemoteHost();
loadChannels(false);
