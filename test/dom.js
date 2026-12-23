'use strict';
/* DOM-level smoke test of the client with a mocked WebSocket.
   Usage: node test/dom.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log('  ✓', msg); }
  else { failed++; console.error('  ✗', msg); }
}

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'sequence', 'index.html'), 'utf8')
  .replace(/<script src="vendor\/qrcode.js"><\/script>/, '')
  .replace(/<script src="icons.js"><\/script>/, '')
  .replace(/<script src="sound.js"><\/script>/, '')
  .replace(/<script src="app.js"><\/script>/, '');

const dom = new JSDOM(html, { url: 'http://localhost:8080/sequence', runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
const { document } = window;

// ---- mocks ----
class MockWS {
  constructor(url) { this.url = url; this.readyState = 1; this.sent = []; MockWS.inst = this; }
  send(o) { this.sent.push(JSON.parse(o)); }
  close() { this.readyState = 3; }
  static emit(obj) { const h = MockWS.inst.onmessage; if (h) h({ data: JSON.stringify(obj) }); }
}
window.WebSocket = MockWS;
window.AudioContext = class { createOscillator() { return { connect(){}, start(){}, stop(){}, frequency:{ setValueAtTime(){}, exponentialRampToValueAtTime(){} } }; } createGain() { return { connect(){}, gain:{ setValueAtTime(){}, exponentialRampToValueAtTime(){} } }; } destination = {}; currentTime = 0; };
window.qrcode = () => ({ addData(){}, make(){}, getModuleCount: () => 21, isDark: () => Math.random() < 0.5 });
window.copiedTexts = [];
window.navigator.clipboard = { writeText: text => { window.copiedTexts.push(text); return Promise.resolve(); } };
const micTrack = { kind: 'audio', enabled: true, stopped: false, stop() { this.stopped = true; } };
const micStream = { getTracks: () => [micTrack], getAudioTracks: () => [micTrack] };
Object.defineProperty(window.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: () => Promise.resolve(micStream) } });
window.MediaRecorder = class {
  constructor(stream, options = {}) { this.stream = stream; this.mimeType = options.mimeType || 'audio/webm'; this.state = 'inactive'; }
  static isTypeSupported(type) { return type.startsWith('audio/webm'); }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    if (this.ondataavailable) this.ondataavailable({ data: new window.Blob(['a'.repeat(180)], { type: 'audio/webm' }) });
    if (this.onstop) this.onstop();
  }
};
window.playedVoiceIds = [];
window.HTMLMediaElement.prototype.play = function() { window.playedVoiceIds.push(this.dataset.voiceId); return Promise.resolve(); };
window.HTMLMediaElement.prototype.pause = function() {};
window.spokenMessages = [];
window.spokenUtterances = [];
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
window.speechSynthesis = {
  getVoices() { return [
    { name: 'Gujarati Male', lang: 'gu-IN', gender: 'male' },
    { name: 'Gujarati Female Janki', lang: 'gu-IN', gender: 'female' },
    { name: 'Microsoft Aditi - English (India)', lang: 'en-IN' },
  ]; },
  cancel() {},
  speak(utterance) {
    window.spokenMessages.push(utterance.text);
    window.spokenUtterances.push(utterance);
  },
};

// load icons.js, sound.js and app.js in the window
const strip = s => s.replace(/^['"]use strict['"];\s*/, '');
window.eval(strip(fs.readFileSync(path.join(__dirname, '..', 'public', 'shared', 'sound.js'), 'utf8')) + '\nwindow.Snd = Snd;');
window.eval(strip(fs.readFileSync(path.join(__dirname, '..', 'public', 'shared', 'icons.js'), 'utf8')) + '\nwindow.iconSVG = iconSVG; window.mountIcons = mountIcons;');
const appSrc = strip(fs.readFileSync(path.join(__dirname, '..', 'public', 'sequence', 'app.js'), 'utf8'));
window.eval(appSrc);

function mkState(overrides = {}) {
  const board = [];
  const keys = ['AS','2H','3D','4C','5S','6H','7D','8C','9S','10H'];
  for (let i = 0; i < 100; i++) {
    const corner = i === 0 || i === 9 || i === 90 || i === 99;
    board.push({ key: corner ? null : keys[i % 10], chip: null, corner });
  }
  return Object.assign({
    t: 'state', code: 'ABCDEF', gameType: 'sequence', phase: 'playing', you: 's1', hostId: 's1',
    seats: [
      { id: 's1', name: 'Tester', isBot: false, skill: 'pro', connected: true, autoPilot: false, team: 0 },
      { id: 'b1', name: 'Nova (bot)', isBot: true, skill: 'pro', connected: true, autoPilot: false, team: 1 },
    ],
    teams: [['Tester'], ['Nova (bot)']],
    seqNeeded: 2, seqCount: [0, 0], deckCount: 80, discardCount: 4, locked: [],
    board, turn: 's1', winner: null, lastAction: null, log: [], chat: [], moveNo: 1,
    hand: [
      { uid: 'c1', key: 'AS', kind: 'n', dead: false },
      { uid: 'c2', key: 'JH', kind: 'w2', dead: false },
      { uid: 'c3', key: 'JS', kind: 'w1', dead: false },
      { uid: 'c4', key: '3D', kind: 'n', dead: true },
    ],
    yourTurn: true,
  }, overrides);
}

console.log('DOM smoke tests');

// 0. first page (mode select)
ok(!document.querySelector('#modeView').classList.contains('hidden'), 'first page: mode view visible on load');
window.localStorage.setItem('perfectgames.sequence.savedSeat', JSON.stringify({ room: 'SAVED1', name: 'Host', token: 'saved-host-token' }));
window.startFlow();
ok(!document.querySelector('#savedSeatCard').classList.contains('hidden') && document.querySelector('#savedSeatName').textContent === 'Host', 'saved seat is offered after reopening the game on the same browser');
document.querySelector('#btnRestoreSeat').click();
const savedJoin = MockWS.inst.sent.find(m => m.t === 'join' && m.room === 'SAVED1');
ok(savedJoin && savedJoin.name === 'Host' && savedJoin.token === 'saved-host-token', 'Rejoin uses the locally remembered room, player name, and token');
document.querySelector('#btnForgetSeat').click();
ok(window.localStorage.getItem('perfectgames.sequence.savedSeat') === null, 'Forget removes locally remembered seat credentials');
ok(!!document.querySelector('#btnBots') && !!document.querySelector('#btnFriends'), 'first page: both play modes present');
ok(document.querySelectorAll('#miniBoard i').length === 100, 'first page: mini board art rendered');

// 0c. join by room code (first page)
ok(!!document.querySelector('#joinCodeInput'), 'first page has room-code join input');
ok(!!document.querySelector('#joinTokenInput'), 'room-code join offers an optional reconnect token field');
ok(document.querySelector('.mode-reconnect-row p').textContent.includes('Each token belongs to one player'), 'room-code join clarifies that reconnect tokens are seat-specific');
document.querySelector('#modeName').value = 'Alice';
document.querySelector('#joinCodeInput').value = 'ABC123';
document.querySelector('#joinTokenInput').value = 'saved-seat-token';
document.querySelector('#joinCodeBtn').click();
const jmsg = MockWS.inst.sent.find(s => s.t === 'join' && s.room === 'ABC123');
ok(!!jmsg && jmsg.room === 'ABC123', 'join with room code sent (' + (jmsg && jmsg.room) + ')');
ok(jmsg && jmsg.name === 'Alice' && jmsg.token === 'saved-seat-token', 'room-code join sends the entered player name and reconnect token');

// bot setup modal opens and quick-play message is sent
document.querySelector('#btnBots').click();
ok(!document.querySelector('#botModal').classList.contains('hidden'), 'bot setup modal opens');
document.querySelectorAll('#botCountRow button')[2].click(); // "3" bots
ok(document.querySelectorAll('#botCountRow button')[2].classList.contains('on'), 'bot count 3 selected');
document.querySelector('#botStart').click();
ok(document.querySelector('#botModal').classList.contains('hidden'), 'bot modal closes on start');
const qp = MockWS.inst.sent.find(s => s.t === 'quickPlay');
ok(!!qp && qp.bots === 3, 'quickPlay message sent with 3 bots');

// 0b. friends mode: two options, hotseat setup
document.querySelector('#btnFriends').click();
ok(!document.querySelector('#friendsModal').classList.contains('hidden'), 'friends modal opens');
ok(!!document.querySelector('#btnSame') && !!document.querySelector('#btnDevices'), 'same device + different devices options present');
document.querySelector('#btnSame').click();
ok(document.querySelector('#friendsModal').classList.contains('hidden') && !document.querySelector('#hotseatModal').classList.contains('hidden'), 'same device opens hotseat modal');
ok(document.querySelectorAll('#hsCountRow button').length === 5, 'hotseat player count 2..6');
document.querySelectorAll('#hsCountRow button')[1].click(); // 3 players
ok(document.querySelectorAll('#hsNames .hs-name-row').length === 3, '3 name rows generated');
const cyInput = document.querySelectorAll('#hsNames input')[2];
cyInput.value = 'Cy';
cyInput.dispatchEvent(new window.Event('input', { bubbles: true }));
document.querySelector('#hsStart').click();
const lp = MockWS.inst.sent.find(s => s.t === 'localPlay');
ok(!!lp && lp.names.length === 3 && lp.names[2] === 'Cy', 'localPlay sent with 3 player names');
document.querySelector('#btnHome').click(); // back to menu for next tests

// 1. lobby render (online)
MockWS.emit({ t: 'state', code: 'ABCDEF', phase: 'lobby', you: 's1', hostId: 's1', canSwitchTeams: false,
  seats: [{ id: 's1', name: 'Tester', isBot: false, connected: true, autoPilot: false, team: -1 }],
  teams: [], seqNeeded: null, seqCount: null, board: null, locked: [], hand: [], turn: null, winner: null, lastAction: null, log: [], chat: [], moveNo: 0 });
ok(document.querySelector('#modeView').classList.contains('hidden'), 'mode view hidden once in a room');
ok(!document.querySelector('#lobbyView').classList.contains('hidden'), 'lobby view visible');
ok(document.querySelector('#lobbyView .prow .pname').textContent.includes('Tester'), 'player listed in lobby');
ok(document.querySelector('#inviteLink').value.includes('ABCDEF'), 'lobby invite link shows the room');
ok(document.querySelector('#lobbyCodeBig').textContent === 'ABCDEF', 'lobby room code hero shown');
ok(!!document.querySelector('#inviteActions [data-act="copyCode"]'), 'lobby has copy-code button');
ok(!!document.querySelector('#inviteActions [data-act="copyLink"]'), 'lobby has copy-link button');

ok(document.querySelector('#setupInfo').textContent.includes('Waiting'), 'team preview shows waiting state for 1 player');
ok(document.querySelector('#waitText').textContent.includes('Waiting'), 'waiting row animates while room is not full');

// 1b. local (same-device) lobby: pass & play note + team preview + switching
MockWS.emit({ t: 'state', code: 'LOCAL1', phase: 'lobby', you: 'l1', hostId: 'l1', isLocal: true, canSwitchTeams: true,
  seats: [
    { id: 'l1', name: 'Ann', isBot: false, connected: true, autoPilot: false, team: 0 },
    { id: 'l2', name: 'Bob', isBot: false, connected: true, autoPilot: false, team: 0 },
    { id: 'l3', name: 'Cy', isBot: false, connected: true, autoPilot: false, team: 1 },
    { id: 'l4', name: 'Dee', isBot: false, connected: true, autoPilot: false, team: 1 },
  ],
  teams: [], seqNeeded: null, seqCount: null, board: null, locked: [], hand: [], turn: null, winner: null, lastAction: null, log: [], chat: [], moveNo: 0 });
ok(document.querySelector('#inviteCard').textContent.includes('Pass'), 'local lobby shows pass & play note (no link)');
ok(!document.querySelector('#inviteLink'), 'no invite link in local mode');
ok(document.querySelector('#setupInfo').textContent.includes('2 teams'), 'team preview shows 2 teams');
ok(document.querySelector('#setupInfo').textContent.includes('Ann'), 'team preview lists players');
ok(document.querySelectorAll('[data-switch]').length === 4, 'switch-team buttons for all 4 players');
document.querySelector('[data-switch="l3"]').click();
ok(MockWS.inst.sent.some(s => s.t === 'setTeam' && s.seatId === 'l3' && s.team === 0), 'setTeam sent when switching');
ok(document.querySelector('#lobbyTitle').textContent.includes('Same device'), 'lobby title reflects same-device mode');
ok(document.querySelectorAll('.team-group').length === 2, 'two team groups rendered (red + blue)');
ok(document.querySelectorAll('.tg-members .prow').length === 4, 'all 4 players shown inside team groups');

// 2. game render
MockWS.emit(mkState({ rejoinToken: 'server-token-abc', rejoinCredentials: [
  { seatId: 's1', name: 'Tester', token: 'server-token-abc' },
  { seatId: 's2', name: 'Friend', token: 'friend-token-xyz' },
] }));
ok(document.querySelector('#gameView') && !document.querySelector('#gameView').classList.contains('hidden'), 'game view visible');
document.querySelector('.panel-tabs button[data-tab="chat"]').click();
ok(document.querySelector('#voiceRecordButton') && document.querySelector('#voiceRecordButton').textContent === 'Hold to record', 'ongoing Sequence chat offers a hold-to-record voice message button');
ok(document.querySelector('.voice-message-note').textContent.includes('release to send'), 'voice message controls explain hold-to-record behavior');
const sendRow = document.querySelector('#panelBody .chat-input-row');
const recordCard = document.querySelector('#panelBody .voice-message-card');
ok(!!sendRow && !!recordCard && !!(sendRow.compareDocumentPosition(recordCard) & window.Node.DOCUMENT_POSITION_FOLLOWING), 'voice recorder is below Send so it stays reachable after new chat messages');
document.querySelector('.panel-tabs button[data-tab="players"]').click();
ok(!!document.querySelector('.host-recovery-card') && document.querySelector('.host-recovery-card').textContent.includes('friend-token-xyz'), 'host can see every human player’s personal recovery credentials');
document.querySelector('[aria-label="Copy Friend reconnect token"]').click();
ok(window.copiedTexts.at(-1) === 'friend-token-xyz', 'host can copy another player’s seat-specific token');
document.querySelector('[aria-label="Copy Friend rejoin link"]').click();
ok(new URL(window.copiedTexts.at(-1)).searchParams.get('p') === 'friend-token-xyz', 'host can copy the matching player-specific rejoin URL');
ok(!document.querySelector('#panelBody').textContent.includes('undefined cards'), 'Players tab omits card-count tags when the server provides no count');
ok(!!document.querySelector('#panelBody .room-code-card') && document.querySelector('#panelBody .room-code-card').textContent.includes('ABCDEF'), 'room code appears at the bottom of the Players tab during play');
document.querySelector('#panelBody .room-code-copy').click();
ok(window.copiedTexts.at(-1) === 'ABCDEF', 'room code in the Players tab copies on tap');
const personalLink = document.querySelector('#personalRejoinLink');
const personalUrl = new URL(personalLink.href);
const displayedToken = document.querySelector('.room-detail-row code').textContent;
ok(personalUrl.searchParams.get('r') === 'ABCDEF' && personalUrl.searchParams.get('p') === displayedToken, 'personal link contains the room code and matching reconnect token');
ok(displayedToken === 'server-token-abc', 'client displays the reconnect token issued for its server seat');
const persistedSeat = JSON.parse(window.localStorage.getItem('perfectgames.sequence.savedSeat'));
ok(persistedSeat && persistedSeat.room === 'ABCDEF' && persistedSeat.name === 'Tester' && persistedSeat.token === 'server-token-abc', 'active player’s own seat is automatically remembered on this browser');
ok(personalLink.getAttribute('target') == null, 'personal rejoin link opens in the same tab to reclaim the seat');
document.querySelector('[data-copy-kind="token"]').click();
ok(window.copiedTexts.at(-1) === displayedToken, 'reconnect token copies from the Players tab');
document.querySelector('[data-copy-kind="url"]').click();
ok(window.copiedTexts.at(-1) === personalLink.href, 'full tokenized rejoin URL copies from the Players tab');
MockWS.emit(mkState({ rejoinCredentials: [], seats: [
  { id: 's1', name: 'Tester', isBot: false, skill: 'pro', connected: true, autoPilot: false, team: 0, handCount: 4 },
  { id: 's2', name: 'Friend', isBot: false, skill: 'pro', connected: false, autoPilot: true, team: 1, handCount: 4 },
] }));
document.querySelector('.panel-tabs button[data-tab="players"]').click();
ok(document.querySelector('.tag.presence.online')?.textContent === 'Online', 'Players tab marks connected players Online');
ok(document.querySelector('.tag.presence.offline')?.textContent === 'Offline' && document.querySelector('.tag.presence.offline')?.title.includes('left'), 'Players tab marks disconnected or departed players Offline');
ok(document.querySelector('#panelBody').textContent.includes('Auto'), 'offline players show when auto-play has taken over');
ok(document.querySelectorAll('#board .cell').length === 100, 'board has 100 cells');
ok(document.querySelectorAll('#board .cell.corner').length === 4, 'board has 4 free corners');
ok(document.querySelectorAll('#board .cell .c-r').length === 192, 'every card shows corner ranks (2 per card)');
ok(document.querySelectorAll('#board .cell .c-s').length === 192, 'every card shows corner suit icons (2 per card)');
ok(document.querySelectorAll('#board .cell .c-center').length === 96, 'every card shows a big center suit');
ok(document.querySelectorAll('#board .cell .corner').length === 0, 'no mini corner icons on cards');
ok(document.querySelectorAll('#board .cell.red-suit').length > 0 && document.querySelectorAll('#board .cell.black-suit').length > 0, 'suits are color-coded red/black');
ok(document.querySelectorAll('#hand .card').length === 4, 'hand shows 4 cards');
ok(document.querySelector('#hand .card.dead-card'), 'dead card is marked');
ok(document.querySelector('#turnBanner').classList.contains('your'), 'turn banner shows your turn');
ok(!!(document.querySelector('#handArea').compareDocumentPosition(document.querySelector('#turnBanner')) & window.Node.DOCUMENT_POSITION_FOLLOWING), 'turn banner is positioned below the hand');
ok(window.spokenMessages.at(-1) === "It's Tester's turn.", 'voice announces the active player on game start');
ok(window.spokenUtterances.at(-1).lang === 'gu-IN', 'turn announcement requests Gujarati');
ok(window.spokenUtterances.at(-1).voice.name.includes('Janki'), 'available feminine Gujarati voice is preferred');
ok(document.querySelector('#btnVoice').getAttribute('aria-pressed') === 'true', 'voice announcements are enabled by default');

// 2b. jack cards have the new redesigned UI
ok(!!document.querySelector('#hand .card.jack.two-eye .c-pill'), 'wild jack shows WILD pill');
ok(!!document.querySelector('#hand .card.jack.two-eye .c-corner.tl'), 'wild jack shows corner index');
ok(!!document.querySelector('#hand .card.jack.one-eye .c-pill'), 'remove jack shows REMOVE pill');
ok(!!document.querySelector('#hand .card.jack.one-eye .c-eye svg'), 'remove jack shows eye icon');
ok(!document.querySelector('#btnPanel'), 'chat FAB removed from bottom');

// 3. card selection highlights targets
const cardEls = [...document.querySelectorAll('#hand .card')];
cardEls[0].click(); // AS — matches cells 10..80 (i%10==0, corners 0 & 90 have no card)
ok(document.querySelectorAll('#board .cell.target').length === 8, 'AS highlights 8 matching open cells');
cardEls[0].click(); // deselect
ok(document.querySelectorAll('#board .cell.target').length === 0, 'deselect clears highlights');

// wild jack selection
cardEls[1].click(); // JH wild
ok(document.querySelectorAll('#board .cell.target').length === 96, 'wild jack highlights all 96 open cells');
cardEls[1].click();

// one-eyed jack selection
cardEls[2].click();
ok(document.querySelectorAll('#board .cell.remove-target').length === 0, 'no removable chips (empty board)');
ok(!!document.querySelector('#discardBar'), 'discard bar offered when nothing to remove');
document.querySelector('#discardBar').click();
const discardSent = MockWS.inst.sent.some(s => s.t === 'playJack1' && s.cell === null && s.uid === 'c3');
ok(discardSent, 'discard jack sent with cell=null');

// 4. play action via board click
MockWS.emit(mkState({ moveNo: 2 }));
ok(window.spokenMessages.length === 1, 'same-turn state updates do not repeat the voice announcement');
const c1 = [...document.querySelectorAll('#hand .card')][0];
c1.click();
const target = document.querySelector('#board .cell.target');
target.click();
const playSent = MockWS.inst.sent.some(s => s.t === 'play' && s.uid === 'c1' && typeof s.cell === 'number');
ok(playSent, 'clicking a target cell sends play action');

// 5. chips render with team colors
const st5 = mkState({ moveNo: 3 });
st5.board[5].chip = 0;
st5.board[6].chip = 1;
st5.board[7].chip = 0;
MockWS.emit(st5);
const chips = document.querySelectorAll('#board .cell .chip');
ok(chips.length === 3, '3 chips rendered');
ok(chips[0].style.getPropertyValue('--tc') === '#ff5b5b', 'team 0 chip is red');

// 6. one-eyed jack removal targets
const st6 = mkState({ moveNo: 4 });
st6.board[6].chip = 1; // opponent chip
MockWS.emit(st6);
const cards6 = [...document.querySelectorAll('#hand .card')];
cards6[2].click(); // JS
ok(document.querySelectorAll('#board .cell.remove-target').length === 1, 'opponent chip highlighted for removal');
document.querySelector('#board .cell.remove-target').click();
ok(MockWS.inst.sent.some(s => s.t === 'playJack1' && s.cell === 6), 'removal sent with target cell');
const removedState = mkState({
  moveNo: 5, turn: 'b1', yourTurn: false,
  lastAction: { type: 'remove', by: 's1', team: 0, cell: 6, cardKey: 'JS', moveNo: 5 },
});
MockWS.emit(removedState);
ok(document.querySelector('.cell[data-i="6"]').classList.contains('last-cell'), 'removed board card receives the same bright last-move highlight');

// 6b. explicitly choose the exact five-card window in an overlong line
const seqPickState = mkState({
  moveNo: 6, turn: 's1', yourTurn: true, seqCount: [1, 0],
  sequences: [{ team: 0, cells: [30, 31, 32, 33, 34] }],
  pendingSequence: {
    by: 's1', team: 0, target: 1, total: 1, selectedCount: 0,
    options: [[30, 31, 32, 33, 34], [31, 32, 33, 34, 35]],
  },
});
[30, 31, 32, 33, 34, 35].forEach(i => { seqPickState.board[i].chip = 0; });
MockWS.emit(seqPickState);
ok([30, 31, 32, 33, 34].every(i => document.querySelector(`.cell[data-i="${i}"]`).classList.contains('sequence-cell')), 'completed five-card line remains visibly marked');
const sequenceCss = fs.readFileSync(path.join(__dirname, '..', 'public', 'sequence', 'style.css'), 'utf8');
const sequenceRule = sequenceCss.match(/\.sequence-cell\s*\{([^}]*)\}/)?.[1] || '';
ok(/border-color:\s*#273147/i.test(sequenceRule) && /animation:\s*none/i.test(sequenceRule) && /box-shadow:\s*inset/i.test(sequenceRule) && !/box-shadow:\s*[^;]*,\s*0\s+0\s+\d+px/i.test(sequenceRule), 'completed line uses a steady dark border with no glow or pulse');
ok(!document.querySelector('.cell[data-i="35"]').classList.contains('sequence-cell'), 'extra card in the overlong line is not included in the selected sequence');
document.querySelector('.cell[data-i="31"]').click();
ok(document.querySelector('.cell[data-i="35"]').classList.contains('sequence-next-endpoint'), 'first endpoint highlights its matching far endpoint');
document.querySelector('.cell[data-i="35"]').click();
ok(MockWS.inst.sent.some(m => m.t === 'selectSequence' && m.cells[0] === 31 && m.cells[1] === 35), 'choosing both ends submits the selected five-card window');

// 7. winner overlay
const st7 = mkState({ moveNo: 7, phase: 'over', winner: 0, seqCount: [2, 0], yourTurn: false, turn: 's1' });
MockWS.emit(st7);
ok(!document.querySelector('#winnerOverlay').classList.contains('hidden'), 'winner overlay visible');
ok(document.querySelector('#winTitle').textContent.includes('Tester'), 'winner name shown');
ok(document.querySelector('#btnRematch').classList.contains('hidden') === false, 'rematch shown to host');
ok(!!document.querySelector('#winClose'), 'winner overlay has a close button');

// 7b. close the popup → game-over bar appears so the board can be reviewed
document.querySelector('#winClose').click();
ok(document.querySelector('#winnerOverlay').classList.contains('hidden'), 'winner overlay closes on ✕');
ok(!document.querySelector('#gameOverBar').classList.contains('hidden'), 'game-over bar appears');
ok(document.querySelector('#gameOverBar').textContent.includes('wins'), 'bar names the winner');
document.querySelector('#goReopen').click();
ok(!document.querySelector('#winnerOverlay').classList.contains('hidden'), 'overlay reopens from bar');
document.querySelector('#winClose').click();
ok(document.querySelector('#gameOverBar').classList.contains('hidden') === false, 'bar still visible after reopen+close');

// 7c. hotseat: hands switch with the turn
const stH = mkState({
  isLocal: true, moveNo: 8, turn: 's1', yourTurn: true, hand: [],
  seats: [
    { id: 's1', name: 'Ann', isBot: false, connected: true, autoPilot: false, team: 0, handCount: 6 },
    { id: 's2', name: 'Bob', isBot: false, connected: true, autoPilot: false, team: 1, handCount: 6 },
  ],
  teams: [['Ann'], ['Bob']],
  localHands: {
    s1: [{ uid: 'h1', key: 'AS', kind: 'n', dead: false }, { uid: 'h2', key: 'JH', kind: 'w2', dead: false }],
    s2: [{ uid: 'h3', key: 'KH', kind: 'n', dead: false }, { uid: 'h4', key: 'JS', kind: 'w1', dead: false }],
  },
});
MockWS.emit(stH);
ok(document.querySelectorAll('#hand .card').length === 2, 'hotseat shows current player hand (Ann, 2 cards)');
ok(document.querySelector('#turnBanner').textContent.includes('Ann'), 'hotseat banner shows Ann\'s turn');
// Bob's turn → pass overlay HOLDS, hand locked until OK
const stH2 = Object.assign({}, stH, { moveNo: 9, turn: 's2', localHands: stH.localHands });
MockWS.emit(stH2);
ok(document.querySelector('#turnBanner').textContent.includes('Bob'), 'hotseat banner shows Bob\'s turn');
ok(window.spokenMessages.at(-1) === 'Pass the device to Bob.', 'hotseat voice prompts the next player to take the device');
ok(!document.querySelector('#passOverlay').classList.contains('hidden'), 'pass-the-device overlay shown');
ok(document.querySelector('#passName').textContent === 'Bob', 'overlay names the next player');
ok(!!document.querySelector('#passOk'), 'overlay has an OK button');
ok(document.querySelectorAll('#hand .card').length === 0, 'hand hidden while pass screen is up');
ok(!!document.querySelector('#hand .hand-lock'), 'lock placeholder shown in hand area');
// next player taps OK → overlay closes, their cards appear
document.querySelector('#passOk').click();
ok(document.querySelector('#passOverlay').classList.contains('hidden'), 'overlay hides after OK');
ok(document.querySelectorAll('#hand .card').length === 2, 'hand revealed with Bob\'s cards after OK');
const firstCard = document.querySelector('#hand .card');
ok(firstCard.textContent.includes('K') || firstCard.textContent.includes('J'), 'hand switched to Bob\'s cards (KH/JS visible)');
const speechCount = window.spokenMessages.length;
document.querySelector('#btnVoice').click();
const stH3 = Object.assign({}, stH, { moveNo: 10, turn: 's1', localHands: stH.localHands });
MockWS.emit(stH3);
ok(window.spokenMessages.length === speechCount, 'voice toggle silences subsequent turn announcements');
ok(document.querySelector('#btnVoice').getAttribute('aria-pressed') === 'false', 'voice toggle reflects the off state');

// 8. chat renders and is read aloud when voice is enabled
document.querySelector('#btnVoice').click(); // re-enable voice after mute test
MockWS.emit({ t: 'chat', chat: [{ name: 'Nova', text: 'gl hf', at: Date.now() }] });
ok(window.spokenMessages.at(-1) === 'Nova says: gl hf', 'new chat messages are spoken aloud with the sender name');
ok(window.spokenUtterances.at(-1).voice === window.spokenUtterances[0].voice, 'turn and chat announcements use the same selected voice');
// switch to chat tab
const tabs = [...document.querySelectorAll('.panel-tabs button')];
tabs.find(b => b.dataset.tab === 'chat').click();
ok(document.querySelector('.chat-log .msg .who').textContent === 'Nova', 'chat message rendered');
ok(!document.querySelector('#voiceRecordButton'), 'same-device hotseat does not show a network voice message recorder');

// 9. error toast
MockWS.emit({ t: 'error', msg: 'It is not your turn.' });
ok(document.querySelector('#toasts .toast.err'), 'error toast shown');

(async () => {
  // The browser permission prompt and MediaRecorder are represented by fakes here.
  MockWS.emit(mkState({ moveNo: 10, lastAction: null, isLocal: false, seats: [
    { id: 's1', name: 'Tester', isBot: false, connected: true, autoPilot: false, team: 0, handCount: 4 },
    { id: 's2', name: 'Friend', isBot: false, connected: true, autoPilot: false, team: 1, handCount: 4 },
  ] }));
  document.querySelector('.panel-tabs button[data-tab="chat"]').click();
  const recordButton = document.querySelector('#voiceRecordButton');
  recordButton.onpointerdown({ preventDefault() {}, button: 0, pointerId: 1 });
  await new Promise(resolve => setTimeout(resolve, 0));
  ok(document.querySelector('#voiceRecordButton').textContent.includes('Recording'), 'holding the recorder button starts microphone recording');
  await new Promise(resolve => setTimeout(resolve, 500));
  document.querySelector('#voiceRecordButton').onpointerup({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 30));
  const voiceSend = MockWS.inst.sent.find(m => m.t === 'voiceMessage');
  ok(!!voiceSend && voiceSend.mime === 'audio/webm' && voiceSend.audio.length > 100, 'releasing the record button sends a base64 audio chat message');
  ok(micTrack.stopped, 'voice recording releases the microphone after sending');

  MockWS.emit({ t: 'voiceMessage', message: {
    id: 'voice-fixture-1', type: 'voice', fromSeatId: 's2', name: 'Friend', at: Date.now(), mime: 'audio/webm', audio: 'YWFhYWFhYWFhYWFhYWFhYWFh',
  } });
  const receivedClip = document.querySelector('audio[data-voice-id="voice-fixture-1"]');
  ok(!!receivedClip && receivedClip.src.startsWith('data:audio/webm;base64,'), 'received voice message appears as a playable chat clip');
  ok(window.playedVoiceIds.includes('voice-fixture-1'), 'incoming voice clip attempts automatic playback for other players');
  document.querySelector('.panel-tabs button[data-tab="players"]').click();
  MockWS.emit({ t: 'voiceMessage', message: {
    id: 'voice-fixture-2', type: 'voice', fromSeatId: 's2', name: 'Friend', at: Date.now(), mime: 'audio/webm', audio: 'YWFhYWFhYWFhYWFhYWFhYWFh',
  } });
  ok(window.playedVoiceIds.includes('voice-fixture-2'), 'incoming voice messages play even when the Chat tab is not open');
  document.querySelector('.panel-tabs button[data-tab="chat"]').click();
  MockWS.emit({ t: 'voiceHistory', messages: [{
    id: 'voice-history-1', type: 'voice', fromSeatId: 's2', name: 'Friend', at: Date.now(), mime: 'audio/webm', audio: 'YWFhYWFhYWFhYWFhYWFhYWFh',
  }] });
  ok(!!document.querySelector('audio[data-voice-id="voice-history-1"]'), 'recent voice clips are restored from room history on reconnect');

  console.log(failed ? failed + ' FAILED / ' + passed + ' passed' : 'ALL ' + passed + ' DOM TESTS PASSED');
  process.exit(failed ? 1 : 0);
})().catch(err => { console.error(err); process.exit(1); });
