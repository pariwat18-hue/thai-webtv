const params = new URLSearchParams(location.search);
const roomId = (params.get('room') || 'default').trim();

const rState = {
  channels: [],
  currentChannelId: null,
  activeCategory: 'ทั้งหมด',
  volume: 80,
  muted: false,
  search: '',
  peer: null,
  conn: null
};

const rEls = {
  connStatus: document.getElementById('conn-status'),
  roomPill: document.getElementById('room-pill'),
  npNum: document.getElementById('np-num'),
  npName: document.getElementById('np-name'),
  rMute: document.getElementById('r-mute'),
  rVolume: document.getElementById('r-volume'),
  rSearch: document.getElementById('r-search'),
  rCategories: document.getElementById('r-categories'),
  rChannels: document.getElementById('r-channels')
};

rEls.roomPill.textContent = `ห้อง ${roomId}`;

function sendCommand(action, payload = {}) {
  if (!rState.conn || !rState.conn.open) return;
  rState.conn.send({ type: 'command', action, payload });
}

function updateNowPlayingUI() {
  const ch = rState.channels.find((c) => c.id === rState.currentChannelId);
  if (ch) {
    rEls.npNum.textContent = ch.number;
    rEls.npName.textContent = ch.name;
  }
  rEls.rVolume.value = rState.volume;
  rEls.rMute.textContent = rState.muted ? '🔇 ปิดเสียง' : '🔊 เสียง';
  renderRemoteChannels();
}

function renderRemoteChannels() {
  const q = rState.search.trim().toLowerCase();
  const list = rState.channels.filter((ch) => {
    const catOk = rState.activeCategory === 'ทั้งหมด' || ch.category === rState.activeCategory;
    const qOk =
      !q ||
      ch.name.toLowerCase().includes(q) ||
      ch.shortName.toLowerCase().includes(q) ||
      String(ch.number).includes(q);
    return catOk && qOk;
  });

  rEls.rChannels.innerHTML = '';
  for (const ch of list) {
    const btn = document.createElement('button');
    btn.className = `r-ch-btn${ch.id === rState.currentChannelId ? ' active' : ''}`;
    btn.onclick = () => sendCommand('setChannel', { channelId: ch.id });

    const num = document.createElement('span');
    num.className = 'r-ch-num';
    num.textContent = ch.number;

    const info = document.createElement('div');
    info.className = 'r-ch-info';

    const name = document.createElement('span');
    name.className = 'r-ch-name';
    name.textContent = ch.shortName;

    const cat = document.createElement('span');
    cat.className = 'r-ch-cat';
    cat.textContent = ch.category || 'ทั่วไป';

    info.append(name, cat);
    btn.append(num, info);
    rEls.rChannels.appendChild(btn);
  }
}

function connectRemotePeer() {
  if (!window.Peer) {
    rEls.connStatus.textContent = 'ไม่พบโมดูลเชื่อมต่อรีโมท';
    return;
  }

  const peer = new Peer();
  rState.peer = peer;

  peer.on('open', () => {
    const conn = peer.connect(`thaiwebtv-${roomId}`, { reliable: true });
    rState.conn = conn;

    conn.on('open', () => {
      rEls.connStatus.textContent = 'เชื่อมต่อทีวีแล้ว';
      rEls.connStatus.classList.add('connected');
    });

    conn.on('data', (msg) => {
      if (msg && msg.type === 'state' && msg.payload) {
        rState.currentChannelId = msg.payload.currentChannelId;
        rState.volume = msg.payload.volume ?? rState.volume;
        rState.muted = msg.payload.muted ?? rState.muted;
        updateNowPlayingUI();
      }
    });

    conn.on('close', () => {
      rEls.connStatus.textContent = 'หลุดการเชื่อมต่อ กำลังต่อใหม่...';
      rEls.connStatus.classList.remove('connected');
      setTimeout(connectRemotePeer, 2500);
    });
  });

  peer.on('error', () => {
    rEls.connStatus.textContent = 'ไม่พบหน้าจอทีวีห้องนี้ (กำลังลองใหม่...)';
    rEls.connStatus.classList.remove('connected');
    setTimeout(connectRemotePeer, 3000);
  });
}

async function initRemote() {
  const resp = await fetch('/api/channels');
  const data = await resp.json();
  rState.channels = data.channels || [];
  updateNowPlayingUI();
  connectRemotePeer();
}

document.getElementById('r-prev').onclick = () => sendCommand('prevChannel');
document.getElementById('r-next').onclick = () => sendCommand('nextChannel');
document.getElementById('r-mute').onclick = () => sendCommand('toggleMute');
document.getElementById('r-source').onclick = () => sendCommand('switchSource');

rEls.rVolume.addEventListener('input', (e) => {
  sendCommand('setVolume', { volume: Number(e.target.value) });
});

rEls.rSearch.addEventListener('input', (e) => {
  rState.search = e.target.value;
  renderRemoteChannels();
});

rEls.rCategories.addEventListener('click', (e) => {
  const btn = e.target.closest('.r-cat-tab');
  if (!btn) return;
  document.querySelectorAll('.r-cat-tab').forEach((t) => t.classList.remove('active'));
  btn.classList.add('active');
  rState.activeCategory = btn.dataset.cat;
  renderRemoteChannels();
});

initRemote();
