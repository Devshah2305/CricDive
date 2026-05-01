// ===== APP INIT =====
// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyB9VHA9O7n8hhWST7F3xF3zkdnWZ1Wx65U",
  authDomain: "cricdive-72165.firebaseapp.com",
  projectId: "cricdive-72165",
  storageBucket: "cricdive-72165.firebasestorage.app",
  messagingSenderId: "828519704624",
  appId: "1:828519704624:web:c6dbf222a9098a082aa5f5",
  measurementId: "G-QZQMH44LRW"
};

// Initialize Firebase after DOM loads
let firebaseApp, auth, db;

function initializeFirebase() {
  try {
    if (!firebase.apps.length) {
      firebaseApp = firebase.initializeApp(firebaseConfig);
    } else {
      firebaseApp = firebase.apps[0];
    }
    auth = firebaseApp.auth();
    db = firebaseApp.firestore();
    // Make db globally accessible for data.js
    window.db = db;
    console.log('Firebase initialized successfully');
  } catch (error) {
    console.error('Firebase initialization error:', error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Firebase first
  initializeFirebase();
  
  DB.load();
  setupNav();
  setupHamburger();

  // Firebase auth state listener
  if (auth) {
    auth.onAuthStateChanged(async (user) => {
      if (user) {
        // User is signed in
        DB.currentAccount = { id: user.uid, name: user.displayName || user.email, email: user.email };
        await DB.loadFromFirestore(user.uid);
        document.getElementById('authScreen').classList.add('hidden');
        _initApp();
      } else {
        // User is signed out
        DB.currentAccount = null;
        document.getElementById('authScreen').classList.remove('hidden');
      }
    });
  }
});

function _initApp() {
  updateDashboard();
  renderPlayersGrid();
  renderTeamsGrid();
  renderMatchesList();
  updateAccountBtn();

  if (DB.activeMatch && DB.activeMatch.status === 'live') {
    currentMatch = DB.activeMatch;
    showScoringUI();
    updateScoreboard();
  }

  const firstPanel = document.getElementById('analyticsOverview');
  if (firstPanel) { firstPanel.classList.remove('hidden'); firstPanel.classList.add('active'); }
}

// ===== NAVIGATION =====
function setupNav() {
  document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      navigateTo(link.dataset.page);
      document.getElementById('navLinks').classList.remove('open');
    });
  });
}

function navigateTo(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
  document.getElementById('page-' + page)?.classList.add('active');
  document.querySelector(`.nav-link[data-page="${page}"]`)?.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (page === 'analytics') renderAnalytics();
  if (page === 'players') renderPlayersGrid();
  if (page === 'teams') { renderTeamsGrid(); renderPendingInvitesBanner(); }
  if (page === 'matches') renderMatchesList();
  if (page === 'dashboard') updateDashboard();
  if (page === 'tournament') renderTournamentList();
}

function setupHamburger() {
  document.getElementById('hamburger').addEventListener('click', () => {
    document.getElementById('navLinks').classList.toggle('open');
  });
}

// ===== DASHBOARD =====
function updateDashboard() {
  updateQuickStats();
}

function updateQuickStats() {
  const totals = Stats.globalTotals();
  // Hero stats row
  document.getElementById('statPlayers').textContent = DB.players.length;
  document.getElementById('statMatches').textContent = DB.matches.length;
  document.getElementById('statRuns').textContent = totals.runs;
  document.getElementById('statWickets').textContent = totals.wickets;
  // Platform stats cards
  const s2 = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  s2('statPlayers2', DB.players.length);
  s2('statMatches2', DB.matches.length);
  s2('statRuns2', totals.runs);
  s2('statWickets2', totals.wickets);
}

function renderRecentMatches() {
  const container = document.getElementById('recentMatches');
  const recent = [...DB.matches].reverse().slice(0, 5);
  if (!recent.length) {
    container.innerHTML = '<div class="empty-state">No matches yet. <a href="#" onclick="navigateTo(\'scoring\')">Start one now →</a></div>';
    return;
  }
  container.innerHTML = recent.map(matchCardHTML).join('');
}

function renderMatchesList() {
  const container = document.getElementById('matchesList');
  if (!DB.matches.length) {
    container.innerHTML = '<div class="empty-state">No matches recorded yet.</div>';
    return;
  }
  container.innerHTML = [...DB.matches].reverse().map(matchCardHTML).join('');
}

function matchCardHTML(m) {
  const inn1 = m.innings[0];
  const inn2 = m.innings[1];
  const score1 = inn1 ? `${inn1.battingTeam}: ${inn1.runs}/${inn1.wickets}` : '';
  const score2 = inn2 ? `${inn2.battingTeam}: ${inn2.runs}/${inn2.wickets}` : '';
  const isLive = m.status === 'live';
  return `<div class="match-card" onclick="openMatchDetail('${m.id}')">
    <div class="match-card-left">
      <div class="match-card-title">${m.title}</div>
      <div class="match-card-meta">${new Date(m.date).toLocaleDateString('en-GB', {day:'numeric',month:'short',year:'numeric'})} · ${m.overs} overs</div>
      ${isLive ? '<span class="match-status-live"><span class="pulse"></span>Live</span>' : ''}
    </div>
    <div style="display:flex;align-items:center;gap:12px">
      <div style="text-align:right">
        <div class="match-card-score">${score1}</div>
        ${score2 ? `<div class="match-card-score" style="font-size:13px;color:#a1a1aa;margin-top:2px">${score2}</div>` : ''}
        <div class="match-card-result">${m.result || (isLive ? 'In Progress' : '')}</div>
      </div>
      <button class="card-delete-btn" onclick="event.stopPropagation();confirmDeleteMatch('${m.id}','${m.title.replace(/'/g,"\\'")}')">🗑</button>
    </div>
  </div>`;
}

function confirmDeleteMatch(matchId, title) {
  if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
  DB.matches = DB.matches.filter(m => m.id !== matchId);
  DB.save();
  renderMatchesList();
  updateDashboard();
  showToast(`Match deleted`);
}

function openMatchDetail(matchId) {
  const match = DB.getMatch(matchId);
  if (match) showMatchSummary(match);
}

function renderTopPerformers() {
  const container = document.getElementById('topPerformers');
  const topBat = Stats.getTopBatsmen(3);
  const topBwl = Stats.getTopBowlers(3);
  if (!topBat.length && !topBwl.length) {
    container.innerHTML = '<div class="empty-state">Add players and complete matches to see top performers.</div>';
    return;
  }
  let html = '';
  topBat.forEach(({ player, runs }) => { html += performerCardHTML(player, `${runs} runs`, runs); });
  topBwl.forEach(({ player, wickets }) => { html += performerCardHTML(player, `${wickets} wickets`, wickets); });
  container.innerHTML = html || '<div class="empty-state">No data yet.</div>';
}

function performerCardHTML(player, statText, val) {
  const initials = player.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  return `<div class="performer-card" onclick="openPlayerProfile('${player.id}')">
    <div class="performer-avatar">${initials}</div>
    <div class="performer-info">
      <div class="performer-name">${player.name}</div>
      <div class="performer-stat">${player.role}</div>
    </div>
    <div class="performer-val">${val}</div>
  </div>`;
}

// ===== PLAYERS =====
function openAddPlayerModal() {
  document.getElementById('playerNameInput').value = '';
  openModal('addPlayerModal');
  setTimeout(() => document.getElementById('playerNameInput').focus(), 100);
}

function addPlayer() {
  const name = document.getElementById('playerNameInput').value.trim();
  if (!name) { showToast('Enter a player name'); return; }
  const role = document.getElementById('playerRoleInput').value;
  const batStyle = document.getElementById('playerBatStyleInput').value;
  const bowlStyle = document.getElementById('playerBowlStyleInput').value;
  DB.addPlayer({ name, role, batStyle, bowlStyle });
  closeAllModals();
  renderPlayersGrid();
  updateDashboard();
  showToast(`${name} added`);
}

function renderPlayersGrid() {
  const grid = document.getElementById('playersGrid');
  const query = document.getElementById('playerSearch')?.value?.toLowerCase() || '';
  const filtered = DB.players.filter(p => p.name.toLowerCase().includes(query));
  if (!filtered.length) {
    grid.innerHTML = `<div class="empty-state">${DB.players.length ? 'No players match your search.' : 'No players yet. Add your first player.'}</div>`;
    return;
  }
  grid.innerHTML = filtered.map(p => {
    const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const runs = Stats.totalRuns(p);
    const wkts = Stats.totalWickets(p);
    const avg = Stats.battingAverage(p);
    const econ = Stats.economyRate(p);
    const roleCls = { 'Batsman': 'role-bat', 'Bowler': 'role-bowl', 'All-Rounder': 'role-all', 'Wicket-Keeper': 'role-wk' }[p.role] || 'role-bat';
    return `<div class="player-card" onclick="openPlayerProfile('${p.id}')">
      <div class="player-card-top">
        <div class="player-avatar">${initials}</div>
        <div style="flex:1;min-width:0">
          <div class="player-card-name">${p.name}</div>
          <div class="player-card-role"><span class="role-badge ${roleCls}">${p.role}</span></div>
        </div>
        <button class="player-delete-btn" onclick="event.stopPropagation();confirmDeletePlayer('${p.id}','${p.name.replace(/'/g,"\\'")}')">🗑</button>
      </div>
      <div class="player-card-stats">
        <div class="player-mini-stat"><div class="player-mini-stat-val">${runs}</div><div class="player-mini-stat-label">Runs</div></div>
        <div class="player-mini-stat"><div class="player-mini-stat-val">${avg || '—'}</div><div class="player-mini-stat-label">Avg</div></div>
        <div class="player-mini-stat"><div class="player-mini-stat-val">${wkts}</div><div class="player-mini-stat-label">Wickets</div></div>
        <div class="player-mini-stat"><div class="player-mini-stat-val">${econ || '—'}</div><div class="player-mini-stat-label">Economy</div></div>
      </div>
    </div>`;
  }).join('');
}

function filterPlayers() { renderPlayersGrid(); }

function openPlayerProfile(playerId) {
  const player = DB.getPlayer(playerId);
  if (!player) return;
  const s = Stats.getPlayerSummary(player);
  const initials = player.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  const aiSummary = Stats.generateAISummary(player);
  const roleCls = { 'Batsman': 'role-bat', 'Bowler': 'role-bowl', 'All-Rounder': 'role-all', 'Wicket-Keeper': 'role-wk' }[player.role] || 'role-bat';

  document.getElementById('profilePlayerName').textContent = player.name;
  document.getElementById('playerProfileBody').innerHTML = `
    <div class="profile-header">
      <div class="profile-avatar">${initials}</div>
      <div class="profile-meta">
        <div class="profile-name">${player.name}</div>
        <div class="profile-role">
          <span class="role-badge ${roleCls}">${player.role}</span>
          <span style="margin-left:6px;color:#a1a1aa;font-size:12px">${player.batStyle} bat · ${player.bowlStyle}</span>
        </div>
      </div>
    </div>
    <div class="ai-summary-box">
      <div class="ai-summary-label">Performance Summary</div>
      <div class="ai-summary-text">${aiSummary}</div>
    </div>
    <div class="stats-section-label">Batting</div>
    <div class="profile-stats-grid">
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.runs}</div><div class="profile-stat-label">Runs</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.average || '—'}</div><div class="profile-stat-label">Average</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.strikeRate || '—'}</div><div class="profile-stat-label">Strike Rate</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.highScore}</div><div class="profile-stat-label">High Score</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.innings}</div><div class="profile-stat-label">Innings</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.fifties}</div><div class="profile-stat-label">50s</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.batting.hundreds}</div><div class="profile-stat-label">100s</div></div>
    </div>
    <div class="stats-section-label" style="margin-top:4px">Bowling</div>
    <div class="profile-stats-grid">
      <div class="profile-stat"><div class="profile-stat-val">${s.bowling.wickets}</div><div class="profile-stat-label">Wickets</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.bowling.average || '—'}</div><div class="profile-stat-label">Average</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.bowling.economy || '—'}</div><div class="profile-stat-label">Economy</div></div>
      <div class="profile-stat"><div class="profile-stat-val">${s.bowling.best}</div><div class="profile-stat-label">Best</div></div>
    </div>`;
  openModal('playerProfileModal');
}

// ===== TEAMS =====
function openAddTeamModal() {
  document.getElementById('teamNameInput').value = '';
  document.getElementById('teamSquadCount').textContent = '0';
  // Reset inline form
  document.getElementById('inlinePlayerName').value = '';
  document.getElementById('inlineAddPlayerForm').classList.add('hidden');
  document.getElementById('inlineToggleIcon').textContent = '▾';

  const selector = document.getElementById('teamPlayerSelector');
  if (!DB.players.length) {
    selector.innerHTML = '<div class="squad-selector-empty">No players added yet. Use the form below to add one.</div>';
  } else {
    selector.innerHTML = DB.players.map(p => squadRowHTML(p)).join('');
    _attachTeamSelectorListeners(selector);
  }
  openModal('addTeamModal');
}

function _attachTeamSelectorListeners(selector) {
  selector.querySelectorAll('.squad-player-card').forEach(card => {
    card.addEventListener('click', () => {
      card.classList.toggle('selected');
      document.getElementById('teamSquadCount').textContent =
        selector.querySelectorAll('.squad-player-card.selected').length;
    });
  });
}

function toggleInlineAddPlayer() {
  const form = document.getElementById('inlineAddPlayerForm');
  const icon = document.getElementById('inlineToggleIcon');
  const hidden = form.classList.toggle('hidden');
  icon.textContent = hidden ? '▾' : '▴';
  if (!hidden) setTimeout(() => document.getElementById('inlinePlayerName').focus(), 80);
}

function addPlayerInlineToTeam() {
  const name = document.getElementById('inlinePlayerName').value.trim();
  if (!name) { showToast('Enter a player name'); return; }
  const role = document.getElementById('inlinePlayerRole').value;
  const batStyle = document.getElementById('inlinePlayerBatStyle').value;
  const bowlStyle = document.getElementById('inlinePlayerBowlStyle').value;

  const player = DB.addPlayer({ name, role, batStyle, bowlStyle });

  // Append pre-selected row to selector
  const selector = document.getElementById('teamPlayerSelector');
  // Remove empty state if present
  const empty = selector.querySelector('.squad-selector-empty');
  if (empty) empty.remove();

  const rowHTML = squadRowHTML(player, true);
  selector.insertAdjacentHTML('beforeend', rowHTML);
  const newRow = selector.lastElementChild;
  newRow.addEventListener('click', () => {
    newRow.classList.toggle('selected');
    document.getElementById('teamSquadCount').textContent =
      selector.querySelectorAll('.squad-player-row.selected').length;
  });

  // Update count
  document.getElementById('teamSquadCount').textContent =
    selector.querySelectorAll('.squad-player-card.selected').length;

  // Reset inline form
  document.getElementById('inlinePlayerName').value = '';
  showToast(`${name} added and selected`);
  renderPlayersGrid(); // keep players page in sync
}

function createTeam() {
  const name = document.getElementById('teamNameInput').value.trim();
  if (!name) { showToast('Enter a team name'); return; }
  const selected = [...document.querySelectorAll('#teamPlayerSelector .squad-player-card.selected')].map(r => r.dataset.id);
  DB.addTeam({ name, players: selected });
  closeAllModals();
  renderTeamsGrid();
  showToast(`${name} created`);
}

function renderTeamsGrid() {
  const grid = document.getElementById('teamsGrid');
  const teams = DB.getMyTeams();
  if (!teams.length) {
    grid.innerHTML = '<div class="empty-state">No teams yet. Create your first team.</div>';
    return;
  }
  grid.innerHTML = teams.map(t => {
    const players = t.players.map(id => DB.getPlayer(id)).filter(Boolean);
    return `<div class="team-card">
      <div class="team-card-header">
        <div>
          <div class="team-card-name">${t.name}</div>
          <div class="team-card-count">${players.length} player${players.length !== 1 ? 's' : ''}</div>
        </div>
        <button class="btn btn-sm btn-outline" onclick="openEditTeamModal('${t.id}')">✏️ Edit</button>
      </div>
      <div class="team-players-preview">
        ${players.slice(0, 9).map(p => `<span class="team-player-chip">${p.name}</span>`).join('')}
        ${players.length > 9 ? `<span class="team-player-chip">+${players.length - 9}</span>` : ''}
      </div>
    </div>`;
  }).join('');
}

function openEditTeamModal(teamId) {
  const team = DB.getTeam(teamId);
  if (!team) return;

  document.getElementById('editTeamId').value = teamId;
  document.getElementById('editTeamNameInput').value = team.name;

  const currentIds = new Set(team.players);
  const selector = document.getElementById('editTeamPlayerSelector');

  if (!DB.players.length) {
    selector.innerHTML = '<div class="squad-selector-empty">No players added yet.</div>';
  } else {
    selector.innerHTML = DB.players.map(p => {
      const isSel = currentIds.has(p.id);
      return squadRowHTML(p, isSel);
    }).join('');
    selector.querySelectorAll('.squad-player-card').forEach(card => {
      card.addEventListener('click', () => {
        card.classList.toggle('selected');
        document.getElementById('editTeamSquadCount').textContent =
          selector.querySelectorAll('.squad-player-card.selected').length;
      });
    });
  }

  document.getElementById('editTeamSquadCount').textContent = currentIds.size;
  openModal('editTeamModal');
}

function saveEditTeam() {
  const teamId = document.getElementById('editTeamId').value;
  const name = document.getElementById('editTeamNameInput').value.trim();
  if (!name) { showToast('Enter a team name'); return; }

  const team = DB.getTeam(teamId);
  if (!team) return;

  const selected = [...document.querySelectorAll('#editTeamPlayerSelector .squad-player-card.selected')]
    .map(r => r.dataset.id);

  team.name = name;
  team.players = selected;
  DB.save();

  closeAllModals();
  renderTeamsGrid();
  showToast(`${name} updated`);
}

function confirmDeleteTeam() {
  const teamId = document.getElementById('editTeamId').value;
  const team = DB.getTeam(teamId);
  if (!team) return;
  if (!confirm(`Delete "${team.name}"? This cannot be undone.`)) return;
  DB.deleteTeam(teamId);
  closeAllModals();
  renderTeamsGrid();
  showToast(`${team.name} deleted`);
}

function confirmDeletePlayer(playerId, playerName) {
  if (!confirm(`Delete "${playerName}"? This will also remove them from all teams.`)) return;
  DB.deletePlayer(playerId);
  renderPlayersGrid();
  renderTeamsGrid();
  updateDashboard();
  showToast(`${playerName} deleted`);
}

// ===== NEW MATCH MODAL — STEP FLOW =====
let _matchStep = 1;

function openNewMatchModal() {
  _matchStep = 1;
  document.getElementById('matchTitleInput').value = '';
  document.getElementById('teamAInput').value = '';
  document.getElementById('teamBInput').value = '';
  document.getElementById('oversInput').value = '20';
  document.getElementById('tossWonBy').innerHTML = '<option value="">Select team...</option>';
  document.getElementById('squadCountNum').textContent = '0';
  ['opener1Picker','opener2Picker','bowlerPicker'].forEach(id => {
    document.getElementById(id).innerHTML = '<div class="picker-placeholder">Select batting squad first</div>';
  });

  // Reset toss cards
  document.querySelectorAll('.toss-team-card').forEach(c => c.classList.remove('selected'));
  document.getElementById('tossCardAName').textContent = 'Team A';
  document.getElementById('tossCardBName').textContent = 'Team B';
  // Reset elected cards
  document.getElementById('electedBat').classList.add('active');
  document.getElementById('electedBowl').classList.remove('active');
  document.getElementById('tossElected').value = 'bat';
  // Reset overs chips
  document.querySelectorAll('.overs-chip').forEach(c => c.classList.remove('active'));
  document.querySelector('.overs-chip[onclick="setOvers(20,this)"]')?.classList.add('active');

  // Populate saved team dropdowns in Step 1
  const myTeams = DB.getMyTeams();
  const teamOpts = myTeams.length
    ? myTeams.map(t => `<option value="${t.id}">${t.name}</option>`).join('')
    : '';
  ['A','B'].forEach(side => {
    document.getElementById(`team${side}Select`).innerHTML =
      `<option value="">Select saved team...</option>${teamOpts}`;
  });

  _renderMatchStep(1);
  openModal('newMatchModal');
}

function selectSavedTeam(side, teamId) {
  if (!teamId) return;
  const team = DB.getTeam(teamId);
  if (!team) return;
  document.getElementById(`team${side}Input`).value = team.name;
  // Store team id on the select for use in squad loading
  document.getElementById(`team${side}Select`)._selectedTeamId = teamId;
  updateTossOptions();
}

function _renderMatchStep(step) {
  // Update step indicators
  document.querySelectorAll('.match-step').forEach(el => {
    const s = parseInt(el.dataset.step);
    el.classList.toggle('active', s === step);
    el.classList.toggle('done', s < step);
  });
  // Show/hide panels
  [1,2,3].forEach(s => {
    document.getElementById(`matchStep${s}`).classList.toggle('hidden', s !== step);
  });
  // Footer buttons
  document.getElementById('matchBackBtn').style.display = step > 1 ? 'inline-flex' : 'none';
  document.getElementById('matchNextBtn').textContent = step === 3 ? 'Start Match' : 'Next →';

  if (step === 2) _buildSquadSelectors();
  if (step === 3) _buildStep3();
}

function matchStepNext() {
  if (_matchStep === 1) {
    const title = document.getElementById('matchTitleInput').value.trim();
    const teamA = document.getElementById('teamAInput').value.trim();
    const teamB = document.getElementById('teamBInput').value.trim();
    const toss  = document.getElementById('tossWonBy').value;
    if (!title) { showToast('Enter a match title'); return; }
    if (!teamA || !teamB) { showToast('Enter both team names'); return; }
    if (teamA === teamB) { showToast('Team names must be different'); return; }
    if (!toss) { showToast('Select who won the toss'); return; }    _matchStep = 2;
    _renderMatchStep(2);
  } else if (_matchStep === 2) {
    const aCount = document.querySelectorAll('#squadSelectorA .squad-player-card.selected').length;
    const bCount = document.querySelectorAll('#squadSelectorB .squad-player-card.selected').length;
    if (aCount < 1) { showToast('Select at least 1 player for Team A'); return; }
    if (bCount < 1) { showToast('Select at least 1 player for Team B'); return; }
    _matchStep = 3;
    _renderMatchStep(3);
  } else if (_matchStep === 3) {
    startMatch();
  }
}

function matchStepBack() {
  if (_matchStep > 1) { _matchStep--; _renderMatchStep(_matchStep); }
}

function _buildSquadSelectors() {
  const teamA = document.getElementById('teamAInput').value.trim();
  const teamB = document.getElementById('teamBInput').value.trim();
  document.getElementById('squadLabelA').textContent = teamA || 'Team A';
  document.getElementById('squadLabelB').textContent = teamB || 'Team B';

  // Populate "load team" dropdowns in step 2
  const myTeams = DB.getMyTeams();
  const teamOptions = myTeams.length
    ? myTeams.map(t => `<option value="${t.id}">${t.name}</option>`).join('')
    : '';
  ['A','B'].forEach(side => {
    const sel = document.getElementById(`loadTeamSelect${side}`);
    sel.innerHTML = `<option value="">Load from saved team...</option>${teamOptions}`;
  });

  if (!DB.players.length) {
    document.getElementById('squadSelectorA').innerHTML = '<div class="squad-selector-empty">No players added yet.</div>';
    document.getElementById('squadSelectorB').innerHTML = '<div class="squad-selector-empty">No players added yet.</div>';
    return;
  }

  // Get already-selected IDs to preserve state when going back
  const prevA = new Set([...document.querySelectorAll('#squadSelectorA .squad-player-card.selected')].map(r => r.dataset.id));
  const prevB = new Set([...document.querySelectorAll('#squadSelectorB .squad-player-card.selected')].map(r => r.dataset.id));

  // Get saved team selections from Step 1 dropdowns
  const savedTeamA = document.getElementById('teamASelect')?.value || '';
  const savedTeamB = document.getElementById('teamBSelect')?.value || '';
  const savedPlayersA = savedTeamA ? new Set((DB.getTeam(savedTeamA)?.players || [])) : null;
  const savedPlayersB = savedTeamB ? new Set((DB.getTeam(savedTeamB)?.players || [])) : null;

  ['A','B'].forEach(side => {
    const container = document.getElementById(`squadSelector${side}`);
    const prevSet = side === 'A' ? prevA : prevB;
    const savedSet = side === 'A' ? savedPlayersA : savedPlayersB;

    container.innerHTML = DB.players.map(p => {
      // Pre-select: either previously selected (back nav) or from saved team
      const isSel = prevSet.has(p.id) || (savedSet ? savedSet.has(p.id) : false);
      return squadRowHTML(p, isSel);
    }).join('');

    container.querySelectorAll('.squad-player-card').forEach(card => {
      card.addEventListener('click', () => {
        const otherId = side === 'A' ? 'squadSelectorB' : 'squadSelectorA';
        const otherSel = new Set([...document.querySelectorAll(`#${otherId} .squad-player-card.selected`)].map(r => r.dataset.id));
        if (otherSel.has(card.dataset.id)) {
          showToast('This player is already in the other team');
          return;
        }
        card.classList.toggle('selected');
        document.getElementById(`squadCount${side}`).textContent =
          container.querySelectorAll('.squad-player-card.selected').length;
      });
    });

    document.getElementById(`squadCount${side}`).textContent =
      container.querySelectorAll('.squad-player-card.selected').length;
  });
}

function loadTeamIntoSquad(side, teamId) {
  if (!teamId) return;
  const team = DB.getTeam(teamId);
  if (!team) return;

  const otherId = side === 'A' ? 'squadSelectorB' : 'squadSelectorA';
  const otherSel = new Set([...document.querySelectorAll(`#${otherId} .squad-player-card.selected`)].map(r => r.dataset.id));

  const container = document.getElementById(`squadSelector${side}`);
  const teamPlayerSet = new Set(team.players);
  let blocked = 0;

  container.querySelectorAll('.squad-player-card').forEach(card => {
    if (teamPlayerSet.has(card.dataset.id)) {
      if (otherSel.has(card.dataset.id)) {
        blocked++;
      } else {
        card.classList.add('selected');
      }
    }
  });

  document.getElementById(`squadCount${side}`).textContent =
    container.querySelectorAll('.squad-player-card.selected').length;

  // Auto-fill team name input if empty
  const nameInput = document.getElementById(`team${side}Input`);
  if (!nameInput.value.trim()) {
    nameInput.value = team.name;
    updateTossOptions();
    document.getElementById(`squadLabel${side}`).textContent = team.name;
  }

  // Reset dropdown
  document.getElementById(`loadTeamSelect${side}`).value = '';

  if (blocked > 0) showToast(`${blocked} player(s) already in the other team were skipped`);
  else showToast(`${team.name} squad loaded`);
}

function _buildStep3() {
  const teamA = document.getElementById('teamAInput').value.trim();
  const teamB = document.getElementById('teamBInput').value.trim();
  const tossWonBy = document.getElementById('tossWonBy').value;
  const tossElected = document.getElementById('tossElected').value;

  const battingTeam = tossElected === 'bat' ? tossWonBy : (tossWonBy === teamA ? teamB : teamA);
  const bowlingTeam = battingTeam === teamA ? teamB : teamA;

  // Determine which selector is batting/bowling
  const battingIsA = battingTeam === teamA;
  const battingSquadIds = [...document.querySelectorAll(`#squadSelector${battingIsA ? 'A' : 'B'} .squad-player-card.selected`)].map(r => r.dataset.id);
  const bowlingSquadIds = [...document.querySelectorAll(`#squadSelector${battingIsA ? 'B' : 'A'} .squad-player-card.selected`)].map(r => r.dataset.id);

  const battingPlayers = battingSquadIds.map(id => DB.getPlayer(id)).filter(Boolean);
  const bowlingPlayers = bowlingSquadIds.map(id => DB.getPlayer(id)).filter(Boolean);

  document.getElementById('step3Info').innerHTML =
    `<strong>${battingTeam}</strong> will bat first. <strong>${bowlingTeam}</strong> will bowl. Select your playing XI and opening players.`;
  document.getElementById('battingSquadLabel').textContent = `${battingTeam} — Select Playing XI`;
  document.getElementById('bowlingSquadLabel').textContent = `${bowlingTeam} — Opening Bowler(s)`;

  // Batting squad selector with Select All button
  const batContainer = document.getElementById('battingTeamPlayers');
  batContainer.innerHTML = battingPlayers.map(p => squadRowHTML(p)).join('') ||
    '<div class="squad-selector-empty">No players in batting squad.</div>';
  batContainer.querySelectorAll('.squad-player-card').forEach(card => {
    card.addEventListener('click', () => {
      card.classList.toggle('selected');
      document.getElementById('squadCountNum').textContent =
        batContainer.querySelectorAll('.squad-player-card.selected').length;
      _refreshBattingPickers(battingPlayers);
    });
  });

  // Select All / Deselect All for playing XI
  const selectAllBtn = document.getElementById('battingSelectAllBtn');
  if (selectAllBtn) {
    selectAllBtn.onclick = () => {
      const cards = batContainer.querySelectorAll('.squad-player-card');
      const allSelected = cards.length === batContainer.querySelectorAll('.squad-player-card.selected').length;
      cards.forEach(c => allSelected ? c.classList.remove('selected') : c.classList.add('selected'));
      document.getElementById('squadCountNum').textContent =
        batContainer.querySelectorAll('.squad-player-card.selected').length;
      selectAllBtn.textContent = allSelected ? 'Select All' : 'Deselect All';
      _refreshBattingPickers(battingPlayers);
    };
    selectAllBtn.textContent = 'Select All';
  }

  // Bowling team picker (all bowling squad players)
  _buildPickerFromPlayers('bowlerPicker', bowlingPlayers);
  _buildPickerFromPlayers('bowler1Picker', bowlingPlayers);
  _buildPickerFromPlayers('bowler2Picker', bowlingPlayers);
  
  // Clear batting pickers
  ['opener1Picker','opener2Picker'].forEach(id => {
    document.getElementById(id).innerHTML = '<div class="picker-placeholder">Select batting squad first</div>';
  });

  // Populate captain & keeper card pickers
  document.getElementById('battingCaptainTeamLabel').textContent = `(${battingTeam})`;
  document.getElementById('battingKeeperTeamLabel').textContent = `(${battingTeam})`;
  document.getElementById('bowlingCaptainTeamLabel').textContent = `(${bowlingTeam})`;
  document.getElementById('bowlingKeeperTeamLabel').textContent = `(${bowlingTeam})`;

  const _buildRolePicker = (pickerId, hiddenSelectId, players, autoRole) => {
    const picker = document.getElementById(pickerId);
    const hiddenSel = document.getElementById(hiddenSelectId);
    picker.innerHTML = players.map(p => {
      const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      return `<div class="squad-player-card" data-id="${p.id}">
        <div class="squad-check-icon">✓</div>
        <div class="squad-player-avatar">${initials}</div>
        <div class="squad-player-name">${p.name}</div>
        <div class="squad-player-role">${p.role}</div>
      </div>`;
    }).join('');
    picker.querySelectorAll('.squad-player-card').forEach(card => {
      card.addEventListener('click', () => {
        picker.querySelectorAll('.squad-player-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        if (hiddenSel) hiddenSel.value = card.dataset.id;
      });
    });
    // Auto-select by role
    const autoPlayer = players.find(p => p.role === autoRole);
    if (autoPlayer) {
      const autoCard = picker.querySelector(`[data-id="${autoPlayer.id}"]`);
      if (autoCard) { autoCard.classList.add('selected'); if (hiddenSel) hiddenSel.value = autoPlayer.id; }
    }
  };

  _buildRolePicker('battingCaptainPicker', 'battingCaptainSelect', battingPlayers, null);
  _buildRolePicker('battingKeeperPicker', 'battingKeeperSelect', battingPlayers, 'Wicket-Keeper');
  _buildRolePicker('bowlingCaptainPicker', 'bowlingCaptainSelect', bowlingPlayers, null);
  _buildRolePicker('bowlingKeeperPicker', 'bowlingKeeperSelect', bowlingPlayers, 'Wicket-Keeper');
}

function toggleTwelveBallOver() {
  const checkbox = document.getElementById('twelveBallOverToggle');
  const overs = parseInt(document.getElementById('oversInput').value) || 0;

  if (checkbox.checked && overs % 2 !== 0) {
    showToast('12-ball over requires an even number of overs (e.g. 2, 4, 6, 20)');
    checkbox.checked = false;
    return;
  }

  const isEnabled = checkbox.checked;
  document.getElementById('singleBowlerSection').classList.toggle('hidden', isEnabled);
  document.getElementById('dualBowlerSection').classList.toggle('hidden', !isEnabled);
}

function _refreshBattingPickers(allBattingPlayers) {
  const selectedIds = new Set([...document.querySelectorAll('#battingTeamPlayers .squad-player-card.selected')].map(r => r.dataset.id));
  const players = allBattingPlayers.filter(p => selectedIds.has(p.id));
  ['opener1Picker','opener2Picker'].forEach(pickerId => {
    const cur = document.querySelector(`#${pickerId} .squad-player-card.selected`)?.dataset?.id || null;
    _buildPickerFromPlayers(pickerId, players, cur);
  });
}

// Card-based single-select picker (same style as squad cards)
function _buildPickerFromPlayers(pickerId, players, selectedId = null) {
  const picker = document.getElementById(pickerId);
  if (!players.length) {
    picker.innerHTML = '<div class="picker-placeholder">No players available</div>';
    return;
  }
  // Reuse squad-selector grid layout
  picker.classList.add('squad-selector');
  picker.innerHTML = players.map(p => {
    const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const isSel = p.id === selectedId;
    const isLast = p.dataset?.last === 'true';
    return `<div class="squad-player-card${isSel ? ' selected' : ''}${isLast ? ' disabled' : ''}" data-id="${p.id}" data-last="${isLast || false}">
      <div class="squad-check-icon">✓</div>
      <div class="squad-player-avatar">${initials}</div>
      <div class="squad-player-name">${p.name}</div>
      <div class="squad-player-role">${p.role}</div>
    </div>`;
  }).join('');

  // Single-select click handler
  picker.querySelectorAll('.squad-player-card').forEach(card => {
    card.addEventListener('click', () => {
      if (card.dataset.last === 'true') {
        showToast('A bowler cannot bowl two consecutive overs');
        return;
      }
      picker.querySelectorAll('.squad-player-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
    });
  });
}

function roleBadgeClass(role) {
  return { 'Batsman':'role-bat','Bowler':'role-bowl','All-Rounder':'role-all','Wicket-Keeper':'role-wk' }[role] || 'role-bat';
}

function squadRowHTML(player, preSelected = false) {
  const initials = player.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  return `<div class="squad-player-card${preSelected ? ' selected' : ''}" data-id="${player.id}">
    <div class="squad-check-icon">✓</div>
    <div class="squad-player-avatar">${initials}</div>
    <div class="squad-player-name">${player.name}</div>
    <div class="squad-player-role">${player.role}</div>
  </div>`;
}

function selectPickerRow(el, pickerId) {
  // Legacy fallback — card pickers handle their own clicks now
  if (el.dataset.last === 'true') {
    showToast('A bowler cannot bowl two consecutive overs');
    return;
  }
  document.querySelectorAll(`#${pickerId} .squad-player-card`).forEach(r => r.classList.remove('selected'));
  el.classList.add('selected');
}

function updateTossOptions() {
  const a = document.getElementById('teamAInput').value.trim();
  const b = document.getElementById('teamBInput').value.trim();

  // Update toss card labels
  const cardAName = document.getElementById('tossCardAName');
  const cardBName = document.getElementById('tossCardBName');
  if (cardAName) cardAName.textContent = a || 'Team A';
  if (cardBName) cardBName.textContent = b || 'Team B';

  // Keep hidden select in sync
  const sel = document.getElementById('tossWonBy');
  const currentVal = sel.value;
  sel.innerHTML = '<option value="">Select team...</option>';
  if (a) sel.innerHTML += `<option value="${a}">${a}</option>`;
  if (b) sel.innerHTML += `<option value="${b}">${b}</option>`;
  if (currentVal) sel.value = currentVal;
}

function selectTossWinner(cardId) {
  document.querySelectorAll('.toss-team-card').forEach(c => c.classList.remove('selected'));
  document.getElementById(cardId).classList.add('selected');
  const isA = cardId === 'tossCardA';
  const teamName = document.getElementById(isA ? 'teamAInput' : 'teamBInput').value.trim();
  document.getElementById('tossWonBy').value = teamName;
}

function selectElected(choice) {
  document.getElementById('electedBat').classList.toggle('active', choice === 'bat');
  document.getElementById('electedBowl').classList.toggle('active', choice === 'bowl');
  document.getElementById('tossElected').value = choice;
}

function setOvers(n, btn) {
  document.getElementById('oversInput').value = n;
  document.querySelectorAll('.overs-chip').forEach(c => c.classList.remove('active'));
  btn.classList.add('active');
}

function clearOversChips() {
  document.querySelectorAll('.overs-chip').forEach(c => c.classList.remove('active'));
}

// ===== MODALS =====
function openModal(id) {
  document.getElementById('modalOverlay').classList.remove('hidden');
  document.getElementById(id).classList.remove('hidden');
}

function closeAllModals() {
  document.getElementById('modalOverlay').classList.add('hidden');
  document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
}

// ===== TOAST =====
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('hidden'), 3000);
}

// ===== AUTH SCREEN =====
function switchAuthTab(tab) {
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
  document.getElementById('loginTab').classList.toggle('active', tab === 'login');
  document.getElementById('registerTab').classList.toggle('active', tab === 'register');
}

function togglePw(inputId, btn) {
  const input = document.getElementById(inputId);
  if (input.type === 'password') { input.type = 'text'; btn.textContent = '🙈'; }
  else { input.type = 'password'; btn.textContent = '👁'; }
}

function handleLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!email) { showToast('Enter your email'); return; }
  if (!password) { showToast('Enter your password'); return; }
  if (!auth) { showToast('Firebase is initializing... please try again'); return; }

  auth.signInWithEmailAndPassword(email, password)
    .then((userCredential) => {
      const user = userCredential.user;
      showToast(`Welcome back, ${user.displayName || user.email}`);
    })
    .catch((error) => {
      showToast('Login failed: ' + error.code + ' - ' + error.message);
      console.error('Login error', error);
    });
}

function handleRegister() {
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const role = document.getElementById('regRole').value;
  const errEl = document.getElementById('regErrorMsg');

  const showErr = (msg) => {
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
  };
  errEl.classList.add('hidden');

  if (!name) { showErr('Please enter your name.'); return; }
  if (!email) { showErr('Please enter your email.'); return; }
  if (!password || password.length < 6) { showErr('Password must be at least 6 characters.'); return; }
  if (!auth) { showErr('Firebase is initializing... please try again'); return; }

  auth.createUserWithEmailAndPassword(email, password)
    .then((userCredential) => {
      const user = userCredential.user;
      return user.updateProfile({
        displayName: name
      });
    })
    .then(() => {
      showToast(`Welcome, ${name}`);
    })
    .catch((error) => {
      showErr('Registration failed: ' + error.code + ' - ' + error.message);
      console.error('Registration error', error);
    });
}

function showForgotPassword() {
  const sec = document.getElementById('forgotPasswordSection');
  sec.classList.toggle('hidden');
  if (!sec.classList.contains('hidden')) {
    const email = document.getElementById('loginEmail').value.trim();
    if (email) document.getElementById('forgotEmail').value = email;
    document.getElementById('forgotEmail').focus();
  }
}

function resetPassword() {
  const email = document.getElementById('forgotEmail').value.trim();
  if (!email) { showToast('Enter your email'); return; }
  if (!auth) { showToast('Firebase not initialized'); return; }

  auth.sendPasswordResetEmail(email)
    .then(() => {
      document.getElementById('forgotPasswordSection').classList.add('hidden');
      document.getElementById('forgotNewPassword').value = '';
      showToast('Password reset email sent! Check your inbox.');
    })
    .catch((error) => {
      console.error('Password reset error:', error);
      showToast('Error: ' + error.message);
    });
}


function updateAccountBtn() {
  const acc = DB.currentAccount;
  const avatar = document.getElementById('accountBtnAvatar');
  if (!avatar) return;
  avatar.textContent = acc ? acc.name.charAt(0).toUpperCase() : '?';
}

function openAccountModal() {
  const body = document.getElementById('accountModalBody');
  const title = document.getElementById('accountModalTitle');
  if (DB.currentAccount) {
    _renderAccountProfile(body, title);
  } else {
    _renderAccountSignIn(body, title);
  }
  openModal('accountModal');
}

function _renderAccountSignIn(body, title) {
  title.textContent = 'Sign In / Register';
  body.innerHTML = `
    <p class="invite-hint">Use your mobile number to sign in. If you don't have an account, one will be created for you.</p>
    <div class="form-group">
      <label>Mobile Number</label>
      <input type="tel" id="authMobile" placeholder="+91 98765 43210" />
    </div>
    <div id="authNameGroup" class="form-group hidden">
      <label>Your Name</label>
      <input type="text" id="authName" placeholder="Full name" />
    </div>
    <div id="authRoleGroup" class="form-group hidden">
      <label>Your Role</label>
      <select id="authRole">
        <option value="Batsman">Batsman</option>
        <option value="Bowler">Bowler</option>
        <option value="All-Rounder">All-Rounder</option>
        <option value="Wicket-Keeper">Wicket-Keeper</option>
      </select>
    </div>
    <div class="modal-footer" style="padding:0;margin-top:8px">
      <button class="btn btn-outline" onclick="closeAllModals()">Cancel</button>
      <button class="btn btn-primary" onclick="handleAuth()">Continue</button>
    </div>`;
  setTimeout(() => document.getElementById('authMobile')?.focus(), 80);

  // Show name field if mobile matches no account
  document.getElementById('authMobile').addEventListener('input', function() {
    const mobile = this.value.trim();
    const exists = DB.getAccountByMobile(mobile);
    document.getElementById('authNameGroup').classList.toggle('hidden', !!exists || mobile.length < 7);
    document.getElementById('authRoleGroup').classList.toggle('hidden', !!exists || mobile.length < 7);
  });
}

function _renderAccountProfile(body, title) {
  const acc = DB.currentAccount;
  title.textContent = 'My Account';
  const pendingInvites = DB.getInvitesForMobile(acc.mobile).filter(i => i.status === 'pending');
  const inviteHTML = pendingInvites.length
    ? `<div class="invite-pending-section">
        <div class="form-section-label" style="margin-bottom:10px">Pending Team Invites (${pendingInvites.length})</div>
        ${pendingInvites.map(inv => {
          const team = DB.getTeam(inv.teamId);
          return `<div class="invite-request-row">
            <div class="invite-request-info">
              <div class="invite-request-team">${team ? team.name : 'Unknown Team'}</div>
              <div class="invite-request-date">${new Date(inv.createdAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</div>
            </div>
            <div style="display:flex;gap:6px">
              <button class="btn btn-sm btn-primary" onclick="respondInvite('${inv.id}','accepted')">Accept</button>
              <button class="btn btn-sm btn-outline" onclick="respondInvite('${inv.id}','declined')">Decline</button>
            </div>
          </div>`;
        }).join('')}
      </div>` : '';

  body.innerHTML = `
    <div class="account-profile-header">
      <div class="account-profile-avatar">${acc.name.charAt(0).toUpperCase()}</div>
      <div>
        <div class="account-profile-name">${acc.name}</div>
        <div class="account-profile-mobile">📱 ${acc.mobile}</div>
        <span class="role-badge ${roleBadgeClass(acc.role)}">${acc.role}</span>
      </div>
    </div>
    ${inviteHTML}
    <div class="modal-footer" style="padding:0;margin-top:16px">
      <button class="btn btn-outline btn-danger-outline" onclick="signOut()">Sign Out</button>
    </div>`;
}

function handleAuth() {
  const mobile = document.getElementById('authMobile')?.value.trim();
  if (!mobile || mobile.length < 7) { showToast('Enter a valid mobile number'); return; }

  let acc = DB.getAccountByMobile(mobile);
  if (acc) {
    DB.currentAccount = acc;
    DB.save();
    closeAllModals();
    updateAccountBtn();
    renderPendingInvitesBanner();
    showToast(`Welcome back, ${acc.name}`);
  } else {
    const name = document.getElementById('authName')?.value.trim();
    const role = document.getElementById('authRole')?.value || 'Batsman';
    if (!name) { showToast('Enter your name to register'); return; }
    acc = DB.addAccount({ name, mobile, role });
    DB.currentAccount = acc;
    DB.save();
    closeAllModals();
    updateAccountBtn();
    showToast(`Account created. Welcome, ${name}`);
  }
}

function signOut() {
  if (!auth) { showToast('Firebase not initialized'); return; }
  auth.signOut()
    .then(() => {
      closeAllModals();
      showToast('Signed out');
    })
    .catch((error) => {
      console.error('Sign out error:', error);
      showToast('Error signing out: ' + error.message);
    });
}

// ===== INVITES =====
function openInviteModal() {
  if (!DB.currentAccount) {
    showToast('Sign in first to send invites');
    return;
  }
  const myTeams = DB.getMyTeams();
  if (!myTeams.length) { showToast('Create a team first'); return; }
  document.getElementById('inviteMobileInput').value = '';
  const sel = document.getElementById('inviteTeamSelect');
  sel.innerHTML = '<option value="">Choose a team...</option>' +
    myTeams.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  openModal('inviteModal');
}

function sendInvite() {
  const mobile = document.getElementById('inviteMobileInput').value.trim();
  const teamId = document.getElementById('inviteTeamSelect').value;
  if (!mobile || mobile.length < 7) { showToast('Enter a valid mobile number'); return; }
  if (!teamId) { showToast('Select a team'); return; }

  // Check for duplicate pending invite
  const existing = DB.invites.find(i => i.mobile === mobile && i.teamId === teamId && i.status === 'pending');
  if (existing) { showToast('An invite is already pending for this number'); return; }

  DB.addInvite({ teamId, mobile });
  closeAllModals();
  showToast(`Invite sent to ${mobile}`);
}

function respondInvite(inviteId, status) {
  const inv = DB.invites.find(i => i.id === inviteId);
  if (!inv) return;
  DB.updateInvite(inviteId, status);

  if (status === 'accepted') {
    const team = DB.getTeam(inv.teamId);
    const acc = DB.currentAccount;
    if (team && acc) {
      // Find or create player linked to this account
      let player = DB.players.find(p => p.mobile === acc.mobile);
      if (!player) {
        player = DB.addPlayer({ name: acc.name, role: acc.role, batStyle: 'Right-hand', bowlStyle: 'N/A', mobile: acc.mobile });
      }
      if (!team.players.includes(player.id)) {
        team.players.push(player.id);
        DB.save();
      }
      showToast(`Joined ${team.name}`);
    }
  } else {
    showToast('Invite declined');
  }

  // Re-render profile
  const body = document.getElementById('accountModalBody');
  const title = document.getElementById('accountModalTitle');
  _renderAccountProfile(body, title);
  renderTeamsGrid();
  renderPendingInvitesBanner();
}

function renderPendingInvitesBanner() {
  const banner = document.getElementById('pendingInvitesBanner');
  if (!banner) return;
  const acc = DB.currentAccount;
  if (!acc) { banner.classList.add('hidden'); return; }
  const pending = DB.getInvitesForMobile(acc.mobile).filter(i => i.status === 'pending');
  if (!pending.length) { banner.classList.add('hidden'); return; }
  banner.classList.remove('hidden');
  banner.innerHTML = `<div class="pending-invites-banner">
    <span>📨 You have <strong>${pending.length}</strong> pending team invite${pending.length > 1 ? 's' : ''}.</span>
    <button class="btn btn-sm btn-primary" onclick="openAccountModal()">View</button>
  </div>`;
}


function showAddPlayerInline(side) {
  const form = document.getElementById(`addPlayerForm${side}`);
  form.classList.toggle('hidden');
  if (!form.classList.contains('hidden')) {
    document.getElementById(`playerMobile${side}`).focus();
  }
}

function addPlayerByMobile(side) {
  const mobile = document.getElementById(`playerMobile${side}`).value.trim();
  const name = document.getElementById(`playerName${side}`).value.trim();
  
  if (!mobile || mobile.length < 7) {
    showToast('Enter a valid mobile number');
    return;
  }
  
  // Check if player exists
  let player = DB.players.find(p => p.mobile === mobile);
  
  if (!player) {
    if (!name) {
      showToast('Enter player name for new player');
      return;
    }
    // Create new player
    player = DB.addPlayer({
      name,
      mobile,
      role: 'All-Rounder',
      batStyle: 'Right-hand',
      bowlStyle: 'Right-arm Medium'
    });
    showToast(`${name} added to database`);
  } else {
    showToast(`${player.name} found and added`);
  }
  
  // Add to squad selector
  const container = document.getElementById(`squadSelector${side}`);
  const empty = container.querySelector('.squad-selector-empty');
  if (empty) empty.remove();
  
  // Check if already in list
  const existing = container.querySelector(`[data-id="${player.id}"]`);
  if (existing) {
    existing.classList.add('selected');
    showToast('Player already in list, now selected');
  } else {
    const rowHTML = squadRowHTML(player, true);
    container.insertAdjacentHTML('beforeend', rowHTML);
    const newRow = container.lastElementChild;
    newRow.addEventListener('click', () => {
      const otherId = side === 'A' ? 'squadSelectorB' : 'squadSelectorA';
      const otherSel = new Set([...document.querySelectorAll(`#${otherId} .squad-player-card.selected`)].map(r => r.dataset.id));
      if (otherSel.has(newRow.dataset.id)) {
        showToast('This player is already in the other team');
        return;
      }
      newRow.classList.toggle('selected');
      document.getElementById(`squadCount${side}`).textContent =
        container.querySelectorAll('.squad-player-card.selected').length;
    });
  }
  
  // Update count
  document.getElementById(`squadCount${side}`).textContent =
    container.querySelectorAll('.squad-player-card.selected').length;
  
  // Clear form
  document.getElementById(`playerMobile${side}`).value = '';
  document.getElementById(`playerName${side}`).value = '';
  document.getElementById(`addPlayerForm${side}`).classList.add('hidden');
  
  renderPlayersGrid(); // Update players page
}

// ===== FEATURE CAROUSEL =====
(function () {
  let pos = 0;
  let total = 0;
  let timer = null;
  let locked = false;
  const INTERVAL = 3400;
  const GAP = 20;
  const DURATION = 650; // ms — must match CSS transition

  function getSlides(track) { return Array.from(track.querySelectorAll('.feat-slide')); }

  function calcOffset(idx, slides, track) {
    const sw = slides[0].offsetWidth;
    const ww = track.parentElement.offsetWidth;
    return idx * (sw + GAP) - (ww - sw) / 2;
  }

  function moveTo(track, idx, slides, animate) {
    const offset = calcOffset(idx, slides, track);
    if (!animate) {
      track.style.transition = 'none';
      track.style.transform = `translateX(${-offset}px)`;
      track.offsetHeight; // flush
      track.style.transition = '';
    } else {
      track.style.transform = `translateX(${-offset}px)`;
    }
  }

  function updateUI(realIdx, slides) {
    slides.forEach((s, i) => s.classList.toggle('active', i % total === realIdx));
    document.querySelectorAll('.feat-dot').forEach((d, i) => d.classList.toggle('active', i === realIdx));
  }

  function init() {
    const track = document.getElementById('featTrack');
    const dotsEl = document.getElementById('featDots');
    if (!track) return;

    const origSlides = getSlides(track);
    total = origSlides.length;

    // Duplicate all slides at the end for seamless forward loop
    origSlides.forEach(s => {
      const c = s.cloneNode(true);
      c.classList.add('feat-clone');
      track.appendChild(c);
    });

    const slides = getSlides(track); // now 2*total

    // Dots
    dotsEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const d = document.createElement('button');
      d.className = 'feat-dot' + (i === 0 ? ' active' : '');
      d.addEventListener('click', () => { if (!locked) { pos = i; moveTo(track, pos, slides, true); updateUI(pos, slides); resetTimer(); } });
      dotsEl.appendChild(d);
    }

    document.getElementById('featPrev').addEventListener('click', () => { if (!locked) { step(-1); resetTimer(); } });
    document.getElementById('featNext').addEventListener('click', () => { if (!locked) { step(1);  resetTimer(); } });

    // Swipe
    let sx = 0;
    track.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    track.addEventListener('touchend', e => {
      const d = sx - e.changedTouches[0].clientX;
      if (Math.abs(d) > 36 && !locked) { step(d > 0 ? 1 : -1); resetTimer(); }
    });

    // Click neighbour
    track.addEventListener('click', e => {
      if (locked) return;
      const slide = e.target.closest('.feat-slide');
      if (!slide) return;
      const idx = slides.indexOf(slide) % total;
      if (idx !== pos % total) { pos = idx; moveTo(track, pos, slides, true); updateUI(pos, slides); resetTimer(); }
    });

    pos = 0;
    moveTo(track, 0, slides, false);
    updateUI(0, slides);
    startTimer();
  }

  function step(dir) {
    const track = document.getElementById('featTrack');
    if (!track || locked) return;
    const slides = getSlides(track);

    if (dir > 0) {
      pos++;
      locked = true;
      moveTo(track, pos, slides, true);
      updateUI(pos % total, slides);

      // After animation: if we're now on a clone, silently reset
      setTimeout(() => {
        if (pos >= total) {
          pos = pos % total;
          moveTo(track, pos, slides, false);
          updateUI(pos, slides);
        }
        locked = false;
      }, DURATION);
    } else {
      // Going back: if at 0, jump instantly to clone position then animate back
      if (pos === 0) {
        locked = true;
        moveTo(track, total, slides, false); // jump to clone of slide 0 (at end)
        pos = total - 1;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          moveTo(track, pos, slides, true);
          updateUI(pos, slides);
          setTimeout(() => { locked = false; }, DURATION);
        }));
      } else {
        pos--;
        moveTo(track, pos, slides, true);
        updateUI(pos, slides);
      }
    }
  }

  function startTimer() { timer = setInterval(() => step(1), INTERVAL); }
  function resetTimer()  { clearInterval(timer); startTimer(); }

  window.addEventListener('resize', () => {
    const track = document.getElementById('featTrack');
    if (!track) return;
    moveTo(track, pos % total, getSlides(track), false);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    setTimeout(init, 80);
  }
})();
