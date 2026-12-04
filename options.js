// HolodexPlusExtension — Options page script

const channelTagsEl      = document.getElementById('channelTags');
const newChannelEl       = document.getElementById('newChannel');
const addChannelBtn      = document.getElementById('addChannelBtn');
const topicTagsEl        = document.getElementById('topicTags');
const newTopicEl         = document.getElementById('newTopic');
const addTopicBtn        = document.getElementById('addTopicBtn');
const keywordTagsEl      = document.getElementById('keywordTags');
const newKeywordEl       = document.getElementById('newKeyword');
const addKeywordBtn      = document.getElementById('addKeywordBtn');
const preStartMinEl      = document.getElementById('preStartMin');
const reopenMinEl        = document.getElementById('reopenMin');
const autoplayEnabledEl  = document.getElementById('autoplayEnabled');
const activeTabEl        = document.getElementById('activeTab');
const notificationsEl    = document.getElementById('notificationsEnabled');
const topicKeywordOrgEl         = document.getElementById('topicKeywordOrg');
const closedChannelsListEl      = document.getElementById('closedChannelsList');
const blacklistedChannelsListEl = document.getElementById('blacklistedChannelsList');
const newBlacklistEl            = document.getElementById('newBlacklist');
const blacklistACEl             = document.getElementById('blacklistAC');
const saveBtn                   = document.getElementById('saveBtn');
const saveStatusEl              = document.getElementById('saveStatus');

let channels = [];
let topics   = [];
let keywords = [];

let allChannelSuggestions = [];
let allTopicSuggestions   = [];
let allChannelDetails     = [];  // [{id, name, englishName, org}] from lastStreams

let closedChannels      = {};  // { [channelId]: {name, englishName, org} }
let blacklistedChannels = [];  // [{id, name, englishName, org}]

// ── Init ──────────────────────────────────────────────────────────────────────

(async () => {
  const data = await chrome.storage.local.get([
    'watchedChannels', 'watchedTopics', 'watchedKeywords', 'preStartMin', 'reopenMin',
    'autoplayEnabled', 'activeTab', 'notificationsEnabled', 'topicKeywordOrg',
    'closedChannels', 'blacklistedChannels',
  ]);

  channels = (data.watchedChannels ?? []).map(ch =>
    typeof ch === 'string' ? { name: ch, checkMentions: false } : ch);
  topics   = data.watchedTopics    ?? [];
  keywords = data.watchedKeywords  ?? [];
  preStartMinEl.value       = data.preStartMin           ?? 3;
  reopenMinEl.value         = data.reopenMin             ?? 10;
  autoplayEnabledEl.checked = data.autoplayEnabled       ?? true;
  activeTabEl.checked       = data.activeTab             ?? false;
  notificationsEl.checked   = data.notificationsEnabled  ?? true;
  topicKeywordOrgEl.value   = data.topicKeywordOrg       ?? 'Hololive';
  closedChannels      = data.closedChannels      ?? {};
  blacklistedChannels = data.blacklistedChannels ?? [];

  renderTags();
  renderTopicTags();
  renderKeywordTags();
  renderClosedChannels();
  renderBlacklist();

  await loadSuggestions();

  setupAutocomplete(
    newChannelEl, document.getElementById('channelAC'),
    () => allChannelSuggestions.filter(n => !channels.some(c => c.name === n)),
    val => { newChannelEl.value = val; addChannel(); },
    () => addChannel()
  );
  setupAutocomplete(
    newTopicEl, document.getElementById('topicAC'),
    () => allTopicSuggestions.filter(t => !topics.includes(t)),
    val => { newTopicEl.value = val; addTopic(); },
    () => addTopic()
  );

  setupBlacklistAC();
})();

// Close any open per-channel dropdown when clicking outside
document.addEventListener('click', () => {
  document.querySelectorAll('.tag-dropdown.open').forEach(d => d.classList.remove('open'));
});

// ── Channel tags ──────────────────────────────────────────────────────────────

function renderTags() {
  channelTagsEl.innerHTML = '';
  if (channels.length === 0) {
    channelTagsEl.innerHTML = '<span style="color:#6b7280;font-size:13px;">尚未新增頻道</span>';
    return;
  }
  channels.forEach((entry) => {
    const wrap = document.createElement('div');
    wrap.className = 'tag-wrap';

    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.appendChild(document.createTextNode(entry.name));

    // Gear button
    const gearBtn = document.createElement('button');
    gearBtn.className   = 'tag-opts-btn';
    gearBtn.textContent = '⚙';
    gearBtn.title       = '選項';

    // Dropdown panel
    const dropdown = document.createElement('div');
    dropdown.className = 'tag-dropdown';

    const mentionsLabel = document.createElement('label');
    const mentionsCheck = document.createElement('input');
    mentionsCheck.type    = 'checkbox';
    mentionsCheck.checked = entry.checkMentions ?? false;
    mentionsCheck.addEventListener('change', () => { entry.checkMentions = mentionsCheck.checked; });
    mentionsLabel.appendChild(mentionsCheck);
    mentionsLabel.appendChild(document.createTextNode(' 偵測 mentions（自己的直播／即將開播的預定台存在時，不開提及它的聯動台）'));
    dropdown.appendChild(mentionsLabel);

    gearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.tag-dropdown.open').forEach(d => { if (d !== dropdown) d.classList.remove('open'); });
      dropdown.classList.toggle('open');
    });

    const removeBtn = document.createElement('button');
    removeBtn.className   = 'remove-tag';
    removeBtn.textContent = '✕';
    removeBtn.title       = '移除';
    removeBtn.addEventListener('click', () => {
      channels = channels.filter(c => c !== entry);
      renderTags();
    });

    tag.appendChild(gearBtn);
    tag.appendChild(removeBtn);
    wrap.appendChild(tag);
    wrap.appendChild(dropdown);
    channelTagsEl.appendChild(wrap);
  });
}

addChannelBtn.addEventListener('click', addChannel);

function addChannel() {
  const val = newChannelEl.value.trim();
  if (!val || channels.some(c => c.name === val)) { newChannelEl.value = ''; return; }
  channels.push({ name: val, checkMentions: false });
  newChannelEl.value = '';
  renderTags();
}

// ── Topic tags ────────────────────────────────────────────────────────────────

function renderTopicTags() {
  topicTagsEl.innerHTML = '';
  if (topics.length === 0) {
    topicTagsEl.innerHTML = '<span style="color:#6b7280;font-size:13px;">尚未新增標籤</span>';
    return;
  }
  topics.forEach((t) => {
    const tag = document.createElement('span');
    tag.className = 'tag';
    const name = document.createTextNode(t);
    const btn  = document.createElement('button');
    btn.className   = 'remove-tag';
    btn.textContent = '✕';
    btn.title       = '移除';
    btn.addEventListener('click', () => {
      topics = topics.filter(x => x !== t);
      renderTopicTags();
    });
    tag.appendChild(name);
    tag.appendChild(btn);
    topicTagsEl.appendChild(tag);
  });
}

addTopicBtn.addEventListener('click', addTopic);

function addTopic() {
  const val = newTopicEl.value.trim();
  if (!val || topics.includes(val)) { newTopicEl.value = ''; return; }
  topics.push(val);
  newTopicEl.value = '';
  renderTopicTags();
}

// ── Keyword tags ──────────────────────────────────────────────────────────────

function renderKeywordTags() {
  keywordTagsEl.innerHTML = '';
  if (keywords.length === 0) {
    keywordTagsEl.innerHTML = '<span style="color:#6b7280;font-size:13px;">尚未新增關鍵字</span>';
    return;
  }
  keywords.forEach((k) => {
    const tag = document.createElement('span');
    tag.className = 'tag';
    const name = document.createTextNode(k);
    const btn  = document.createElement('button');
    btn.className   = 'remove-tag';
    btn.textContent = '✕';
    btn.title       = '移除';
    btn.addEventListener('click', () => {
      keywords = keywords.filter(x => x !== k);
      renderKeywordTags();
    });
    tag.appendChild(name);
    tag.appendChild(btn);
    keywordTagsEl.appendChild(tag);
  });
}

addKeywordBtn.addEventListener('click', addKeyword);
newKeywordEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') addKeyword(); });

function addKeyword() {
  const val = newKeywordEl.value.trim();
  if (!val || keywords.includes(val)) { newKeywordEl.value = ''; return; }
  keywords.push(val);
  newKeywordEl.value = '';
  renderKeywordTags();
}
// ── Suggestions / Autocomplete ──────────────────────────────────────────────

async function loadSuggestions() {
  const { lastStreams } = await chrome.storage.local.get('lastStreams');
  if (!Array.isArray(lastStreams)) return;
  const chSet    = new Set();
  const topicSet = new Set();
  const detailMap = new Map();  // id → {id, name, englishName, org}
  for (const s of lastStreams) {
    if (s.channel?.name)         chSet.add(s.channel.name);
    if (s.channel?.english_name) chSet.add(s.channel.english_name);
    if (s.topic_id)              topicSet.add(s.topic_id);
    if (s.channel?.id && !detailMap.has(s.channel.id)) {
      detailMap.set(s.channel.id, {
        id:          s.channel.id,
        name:        s.channel.name         || '',
        englishName: s.channel.english_name || '',
        org:         s.channel.org          || '',
      });
    }
  }
  allChannelSuggestions = [...chSet].sort();
  allTopicSuggestions   = [...topicSet].sort();
  allChannelDetails     = [...detailMap.values()].sort(
    (a, b) => (a.englishName || a.name).localeCompare(b.englishName || b.name));
}

function setupAutocomplete(inputEl, acListEl, getSuggestions, onPick, onEnterNoSel) {
  let activeIdx = -1;
  function getItems() { return [...acListEl.querySelectorAll('li')]; }

  function render() {
    const q        = inputEl.value.trim().toLowerCase();
    const filtered = getSuggestions().filter(s => !q || s.toLowerCase().includes(q));
    activeIdx = -1;
    acListEl.innerHTML = '';
    if (!filtered.length) { acListEl.classList.remove('open'); return; }
    filtered.forEach(s => {
      const li = document.createElement('li');
      li.textContent = s;
      li.addEventListener('mousedown', e => { e.preventDefault(); onPick(s); acListEl.classList.remove('open'); });
      acListEl.appendChild(li);
    });
    acListEl.classList.add('open');
  }

  inputEl.addEventListener('input', render);
  inputEl.addEventListener('focus', render);

  inputEl.addEventListener('keydown', e => {
    const lis = getItems();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, lis.length - 1);
      lis.forEach((li, i) => li.classList.toggle('active', i === activeIdx));
      if (lis[activeIdx]) lis[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, -1);
      lis.forEach((li, i) => li.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'Escape') {
      acListEl.classList.remove('open');
      activeIdx = -1;
    } else if (e.key === 'Enter') {
      if (activeIdx >= 0 && lis[activeIdx]) {
        e.preventDefault();
        onPick(lis[activeIdx].textContent);
        acListEl.classList.remove('open');
      } else {
        acListEl.classList.remove('open');
        onEnterNoSel();
      }
    }
  });

  inputEl.addEventListener('blur', () =>
    setTimeout(() => { acListEl.classList.remove('open'); activeIdx = -1; }, 150));
}
// ── Blacklist combobox ─────────────────────────────────────────────────────────────────────

function getBlacklistCandidates() {
  const watchedNames = new Set(channels.map(c => c.name.toLowerCase()));
  const blacklistedIds = new Set(blacklistedChannels.map(b => b.id));
  return allChannelDetails.filter(d =>
    !blacklistedIds.has(d.id) &&
    !watchedNames.has((d.englishName || '').toLowerCase()) &&
    !watchedNames.has((d.name || '').toLowerCase())
  );
}

function setupBlacklistAC() {
  let activeIdx = -1;
  function getItems() { return [...blacklistACEl.querySelectorAll('li')]; }

  function render() {
    const q = newBlacklistEl.value.trim().toLowerCase();
    const filtered = getBlacklistCandidates().filter(d => {
      const label = (d.englishName || d.name).toLowerCase();
      return !q || label.includes(q) || (d.org || '').toLowerCase().includes(q);
    });
    activeIdx = -1;
    blacklistACEl.innerHTML = '';
    if (!filtered.length) { blacklistACEl.classList.remove('open'); return; }
    filtered.forEach(d => {
      const li = document.createElement('li');
      li.textContent = (d.englishName || d.name) + (d.org ? ` [${d.org}]` : '');
      li.dataset.id  = d.id;
      li.addEventListener('mousedown', e => {
        e.preventDefault();
        addToBlacklistDirectly(d);
        blacklistACEl.classList.remove('open');
      });
      blacklistACEl.appendChild(li);
    });
    blacklistACEl.classList.add('open');
  }

  newBlacklistEl.addEventListener('input', render);
  newBlacklistEl.addEventListener('focus', render);
  newBlacklistEl.addEventListener('keydown', e => {
    const lis = getItems();
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIdx = Math.min(activeIdx + 1, lis.length - 1);
      lis.forEach((li, i) => li.classList.toggle('active', i === activeIdx));
      if (lis[activeIdx]) lis[activeIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIdx = Math.max(activeIdx - 1, -1);
      lis.forEach((li, i) => li.classList.toggle('active', i === activeIdx));
    } else if (e.key === 'Escape') {
      blacklistACEl.classList.remove('open'); activeIdx = -1;
    } else if (e.key === 'Enter' && activeIdx >= 0 && lis[activeIdx]) {
      e.preventDefault();
      const id = lis[activeIdx].dataset.id;
      const d  = allChannelDetails.find(x => x.id === id);
      if (d) { addToBlacklistDirectly(d); blacklistACEl.classList.remove('open'); }
    }
  });
  newBlacklistEl.addEventListener('blur', () =>
    setTimeout(() => { blacklistACEl.classList.remove('open'); activeIdx = -1; }, 150));
}

async function addToBlacklistDirectly(entry) {
  newBlacklistEl.value = '';
  blacklistedChannels.push({ id: entry.id, name: entry.name, englishName: entry.englishName, org: entry.org });
  await chrome.storage.local.set({ blacklistedChannels });
  renderBlacklist();
}

// ── Closed channels / Blacklist ─────────────────────────────────────────────────────────────

function renderClosedChannels() {
  closedChannelsListEl.innerHTML = '';
  const entries = Object.entries(closedChannels);
  if (entries.length === 0) {
    closedChannelsListEl.innerHTML = '<span style="color:#6b7280;font-size:13px;">尚無記錄</span>';
    return;
  }
  entries.forEach(([chId, info]) => {
    const row = document.createElement('div');
    row.className = 'closed-ch-row';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'closed-ch-name';
    nameSpan.textContent = info.englishName || info.name || chId;
    if (info.org) {
      const orgSpan = document.createElement('span');
      orgSpan.className = 'closed-ch-org';
      orgSpan.textContent = `[${info.org}]`;
      nameSpan.appendChild(orgSpan);
    }

    const btn = document.createElement('button');
    btn.className   = 'btn-blacklist';
    btn.textContent = '🚫 加入黑名單';
    btn.addEventListener('click', async () => {
      blacklistedChannels.push({ id: chId, ...info });
      delete closedChannels[chId];
      await chrome.storage.local.set({ closedChannels, blacklistedChannels });
      renderClosedChannels();
      renderBlacklist();
    });

    row.appendChild(nameSpan);
    row.appendChild(btn);
    closedChannelsListEl.appendChild(row);
  });
}

function renderBlacklist() {
  blacklistedChannelsListEl.innerHTML = '';
  if (blacklistedChannels.length === 0) {
    blacklistedChannelsListEl.innerHTML = '<span style="color:#6b7280;font-size:13px;">黑名單為空</span>';
    return;
  }
  blacklistedChannels.forEach((entry) => {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.style.cssText = 'background:#3b0f0f;border-color:#7f1d1d;';
    const name = document.createTextNode(entry.englishName || entry.name || entry.id);
    const btn  = document.createElement('button');
    btn.className   = 'remove-tag';
    btn.textContent = '✕';
    btn.title       = '從黑名單移除';
    btn.addEventListener('click', async () => {
      blacklistedChannels = blacklistedChannels.filter(b => b.id !== entry.id);
      await chrome.storage.local.set({ blacklistedChannels });
      renderBlacklist();
    });
    tag.appendChild(name);
    tag.appendChild(btn);
    blacklistedChannelsListEl.appendChild(tag);
  });
}
// ── Save ──────────────────────────────────────────────────────────────────────

saveBtn.addEventListener('click', async () => {
  const preStartMin = parseInt(preStartMinEl.value, 10) || 3;
  const reopenMin   = parseInt(reopenMinEl.value,   10) || 10;

  await chrome.storage.local.set({
    watchedChannels:      channels,
    watchedTopics:        topics,
    watchedKeywords:      keywords,
    preStartMin,
    reopenMin,
    autoplayEnabled:      autoplayEnabledEl.checked,
    activeTab:            activeTabEl.checked,
    notificationsEnabled: notificationsEl.checked,
    topicKeywordOrg:      topicKeywordOrgEl.value.trim(),
  });

  // Tell background to reload thresholds on next poll
  chrome.runtime.sendMessage({ type: 'SETTINGS_UPDATED' });

  saveStatusEl.textContent = '✓ 設定已儲存';
  setTimeout(() => { saveStatusEl.textContent = ''; }, 2500);
});
