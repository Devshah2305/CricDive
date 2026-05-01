// ===== TOURNAMENT ENGINE =====

// ---- State ----
let _trnStep = 1;
let _trnTeams = []; // { name, teamId (if saved), captain, viceCaptain, players[] }
let _trnFormat = 'league';
let _activeTournamentId = null;

// ---- Step flow ----
function openCreateTournamentModal() {
  _trnStep = 1; _trnTeams = []; _trnFormat = 'league';
  document.getElementById('trnName').value = '';
  document.getElementById('trnOvers').value = '20';
  document.getElementById('trnVenue').value = '';
  document.getElementById('trnStartDate').value = '';
  _renderTrnStep(1);
  openModal('createTournamentModal');
}

function _renderTrnStep(step) {
  document.querySelectorAll('.match-step').forEach(el => {
    const s = parseInt(el.dataset.step);
    el.classList.toggle('active', s === step);
    el.classList.toggle('done', s < step);
  });
  [1,2,3].forEach(s => document.getElementById(`trnStep${s}`).classList.toggle('hidden', s !== step));
  document.getElementById('trnBackBtn').style.display = step > 1 ? 'inline-flex' : 'none';
  document.getElementById('trnNextBtn').textContent = step === 3 ? '🏆 Create Tournament' : 'Next →';
  if (step === 2) _renderTrnTeamStep();
}

function trnStepNext() {
  if (_trnStep === 1) {
    if (!document.getElementById('trnName').value.trim()) { showToast('Enter tournament name'); return; }
    _trnStep = 2; _renderTrnStep(2);
  } else if (_trnStep === 2) {
    if (_trnTeams.length < 2) { showToast('Add at least 2 teams'); return; }
    _trnStep = 3; _renderTrnStep(3);
  } else {
    _createTournament();
  }
}

function trnStepBack() {
  if (_trnStep > 1) { _trnStep--; _renderTrnStep(_trnStep); }
}

function _renderTrnTeamStep() {
  // Saved teams chips
  const saved = document.getElementById('trnSavedTeams');
  const myTeams = DB.getMyTeams();
  if (myTeams.length) {
    saved.innerHTML = myTeams.map(t => {
      const added = _trnTeams.some(x => x.name === t.name);
      return `<span class="trn-saved-team-chip${added ? ' added' : ''}" onclick="addTournamentTeamFromSaved('${t.id}')">${t.name}${added ? ' ✓' : ''}</span>`;
    }).join('');
  } else {
    saved.innerHTML = '<span style="font-size:12px;color:#a0aec0">No saved teams yet.</span>';
  }
  _renderAddedTeams();
}

function addTournamentTeam() {
  const name = document.getElementById('trnTeamNameInput').value.trim();
  if (!name) { showToast('Enter a team name'); return; }
  if (_trnTeams.some(t => t.name.toLowerCase() === name.toLowerCase())) { showToast('Team already added'); return; }
  _trnTeams.push({ name, teamId: null, captain: null, viceCaptain: null, players: [] });
  document.getElementById('trnTeamNameInput').value = '';
  _renderAddedTeams();
  _renderTrnTeamStep();
}

function addTournamentTeamFromSaved(teamId) {
  const team = DB.getTeam(teamId);
  if (!team) return;
  if (_trnTeams.some(t => t.name.toLowerCase() === team.name.toLowerCase())) { showToast('Team already added'); return; }
  const players = team.players.map(id => DB.getPlayer(id)).filter(Boolean);
  _trnTeams.push({ name: team.name, teamId, captain: null, viceCaptain: null, players: team.players });
  _renderAddedTeams();
  _renderTrnTeamStep();
}

function removeTournamentTeam(idx) {
  _trnTeams.splice(idx, 1);
  _renderAddedTeams();
  _renderTrnTeamStep();
}

function _renderAddedTeams() {
  const container = document.getElementById('trnAddedTeams');
  document.getElementById('trnTeamCount').textContent = _trnTeams.length;
  if (!_trnTeams.length) {
    container.innerHTML = '<div class="empty-state" style="padding:20px">No teams added yet.</div>';
    return;
  }
  container.innerHTML = _trnTeams.map((t, i) => {
    const captainName = t.captain ? (DB.getPlayer(t.captain)?.name || t.captain) : '—';
    return `<div class="trn-added-team-row">
      <div>
        <div class="trn-added-team-name">${t.name}</div>
        <div style="font-size:11px;color:#718096;margin-top:2px">Captain: ${captainName}</div>
      </div>
      <div class="trn-added-team-actions">
        <button class="trn-captain-btn" onclick="openCaptainModal(${i})">👑 Captain</button>
        <button class="trn-remove-btn" onclick="removeTournamentTeam(${i})">✕</button>
      </div>
    </div>`;
  }).join('');
}

function selectTrnFormat(el) {
  document.querySelectorAll('.trn-format-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  _trnFormat = el.dataset.format;
  const playoffOpts = document.getElementById('trnPlayoffOptions');
  playoffOpts.classList.toggle('hidden', _trnFormat !== 'league_knockout');
}

// ---- Captain Modal ----
let _captainTeamIdx = -1;
function openCaptainModal(teamIdx) {
  _captainTeamIdx = teamIdx;
  const team = _trnTeams[teamIdx];
  document.getElementById('captainTeamName').textContent = `Team: ${team.name}`;

  let players = [];
  if (team.teamId) {
    const saved = DB.getTeam(team.teamId);
    if (saved) players = saved.players.map(id => DB.getPlayer(id)).filter(Boolean);
  }
  if (!players.length) players = DB.players;

  const opts = players.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
  document.getElementById('captainSelect').innerHTML = opts;
  document.getElementById('viceCaptainSelect').innerHTML = opts;

  if (team.captain) document.getElementById('captainSelect').value = team.captain;
  if (team.viceCaptain) document.getElementById('viceCaptainSelect').value = team.viceCaptain;

  // Show captain modal on top without closing parent
  document.getElementById('captainModal').classList.remove('hidden');
}

function saveCaptain() {
  if (_captainTeamIdx < 0) return;
  const cap = document.getElementById('captainSelect').value;
  const vc = document.getElementById('viceCaptainSelect').value;
  _trnTeams[_captainTeamIdx].captain = cap;
  _trnTeams[_captainTeamIdx].viceCaptain = vc;
  // Only close the captain modal, keep the tournament creation modal open
  document.getElementById('captainModal').classList.add('hidden');
  _renderAddedTeams();
  showToast('Captain saved');
}

// ---- Create Tournament ----
function _createTournament() {
  const name = document.getElementById('trnName').value.trim();
  const overs = parseInt(document.getElementById('trnOvers').value) || 20;
  const venue = document.getElementById('trnVenue').value.trim();
  const startDate = document.getElementById('trnStartDate').value;
  const pointsWin = parseInt(document.getElementById('trnPointsWin').value) || 2;
  const pointsTie = parseInt(document.getElementById('trnPointsTie').value) || 1;
  const pointsLoss = parseInt(document.getElementById('trnPointsLoss').value) || 0;
  const playoffTeams = parseInt(document.getElementById('trnPlayoffTeams')?.value) || 4;

  // Ensure teams exist in DB
  const teams = _trnTeams.map(t => {
    let teamId = t.teamId;
    if (!teamId) {
      const saved = DB.ensureTeamByName(t.name, t.players);
      teamId = saved.id;
    }
    return { ...t, teamId };
  });

  // Generate fixtures
  const fixtures = _generateFixtures(teams, _trnFormat, playoffTeams);

  const tournament = DB.addTournament({
    name, overs, venue, startDate, format: _trnFormat,
    teams, fixtures,
    pointsConfig: { win: pointsWin, tie: pointsTie, loss: pointsLoss },
    playoffTeams,
    status: 'upcoming',
    matchIds: []
  });

  closeAllModals();
  renderTeamsGrid();
  navigateTo('tournament');
  // renderTournamentList is called by navigateTo → tournament
  showToast(`🏆 ${name} created!`);
  // Open the tournament detail immediately
  setTimeout(() => openTournamentDetail(tournament.id), 100);
}

// ---- Fixture Generation ----
function _generateFixtures(teams, format, playoffTeams) {
  const fixtures = { league: [], knockout: [], semifinals: [], final: [] };
  const n = teams.length;

  if (format === 'league' || format === 'league_knockout' || format === 'double_league') {
    const rounds = format === 'double_league' ? 2 : 1;
    let matchNum = 1;
    for (let r = 0; r < rounds; r++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          fixtures.league.push({
            id: `f_${Date.now()}_${matchNum++}`,
            teamA: teams[i].name, teamB: teams[j].name,
            teamAId: teams[i].teamId, teamBId: teams[j].teamId,
            matchId: null, status: 'pending',
            round: r + 1, label: `Match ${matchNum - 1}`
          });
        }
      }
    }
  }

  if (format === 'knockout') {
    // Build bracket from teams
    fixtures.knockout = _buildKnockoutRound(teams.map(t => t.name), 'QF');
  }

  if (format === 'league_knockout') {
    // Playoff slots TBD after league
    for (let i = 0; i < Math.min(playoffTeams, n); i += 2) {
      fixtures.knockout.push({
        id: `ko_${Date.now()}_${i}`,
        teamA: `Qualifier ${i+1}`, teamB: `Qualifier ${i+2}`,
        matchId: null, status: 'pending', label: `Playoff ${Math.floor(i/2)+1}`
      });
    }
  }

  return fixtures;
}

function _buildKnockoutRound(teamNames, stage) {
  const matches = [];
  for (let i = 0; i < teamNames.length; i += 2) {
    matches.push({
      id: `ko_${Date.now()}_${i}`,
      teamA: teamNames[i] || 'TBD', teamB: teamNames[i+1] || 'TBD',
      matchId: null, status: 'pending', label: `${stage} ${Math.floor(i/2)+1}`
    });
  }
  return matches;
}

// ---- Points Table ----
function calcPointsTable(tournament) {
  const table = {};
  tournament.teams.forEach(t => {
    table[t.name] = { name: t.name, teamId: t.teamId, P: 0, W: 0, L: 0, T: 0, NR: 0, Pts: 0, runsFor: 0, ballsFor: 0, runsAgainst: 0, ballsAgainst: 0 };
  });

  const cfg = tournament.pointsConfig || { win: 2, tie: 1, loss: 0 };

  // Go through all league fixtures that have a matchId
  const allFixtures = [...(tournament.fixtures.league || []), ...(tournament.fixtures.knockout || [])];
  allFixtures.forEach(f => {
    if (!f.matchId) return;
    const match = DB.getMatch(f.matchId);
    if (!match || match.status !== 'completed') return;

    const tA = table[f.teamA];
    const tB = table[f.teamB];
    if (!tA || !tB) return;

    tA.P++; tB.P++;

    // Accumulate runs/balls for NRR
    const inn1 = match.innings[0];
    const inn2 = match.innings[1];
    if (inn1 && inn2) {
      const battingFirst = inn1.battingTeam;
      const battingSecond = inn2.battingTeam;
      const rf = battingFirst === f.teamA ? inn1 : inn2;
      const ra = battingFirst === f.teamA ? inn2 : inn1;

      if (table[f.teamA]) {
        table[f.teamA].runsFor += rf.runs;
        table[f.teamA].ballsFor += rf.balls;
        table[f.teamA].runsAgainst += ra.runs;
        table[f.teamA].ballsAgainst += ra.balls;
      }
      if (table[f.teamB]) {
        table[f.teamB].runsFor += ra.runs;
        table[f.teamB].ballsFor += ra.balls;
        table[f.teamB].runsAgainst += rf.runs;
        table[f.teamB].ballsAgainst += rf.balls;
      }
    }

    if (match.result && match.result.includes('won')) {
      const winner = match.result.split(' won')[0];
      if (winner === f.teamA) {
        tA.W++; tA.Pts += cfg.win; tB.L++; tB.Pts += cfg.loss;
      } else if (winner === f.teamB) {
        tB.W++; tB.Pts += cfg.win; tA.L++; tA.Pts += cfg.loss;
      }
    } else if (match.result && match.result.toLowerCase().includes('tie')) {
      tA.T++; tA.Pts += cfg.tie; tB.T++; tB.Pts += cfg.tie;
    } else {
      tA.NR++; tA.Pts += cfg.tie; tB.NR++; tB.Pts += cfg.tie;
    }
  });

  // Calculate NRR
  Object.values(table).forEach(t => {
    const oversFor = t.ballsFor / 6;
    const oversAgainst = t.ballsAgainst / 6;
    const rrFor = oversFor > 0 ? t.runsFor / oversFor : 0;
    const rrAgainst = oversAgainst > 0 ? t.runsAgainst / oversAgainst : 0;
    t.NRR = +(rrFor - rrAgainst).toFixed(3);
  });

  return Object.values(table).sort((a, b) => b.Pts - a.Pts || b.NRR - a.NRR);
}

// ---- Render Tournament List ----
function renderTournamentList() {
  const container = document.getElementById('tournamentList');
  if (!container) return;
  if (!DB.tournaments.length) {
    container.innerHTML = `<div class="empty-state">
      <div style="font-size:48px;margin-bottom:16px">🏆</div>
      <p>No tournaments yet. Create your first tournament!</p>
      <button class="btn btn-primary" style="margin-top:16px" onclick="openCreateTournamentModal()">+ New Tournament</button>
    </div>`;
    return;
  }
  container.innerHTML = DB.tournaments.slice().reverse().map(t => {
    const statusCls = { upcoming: 'trn-status-upcoming', live: 'trn-status-live', completed: 'trn-status-completed' }[t.status] || 'trn-status-upcoming';
    const statusLabel = { upcoming: '📅 Upcoming', live: '🔴 Live', completed: '✅ Completed' }[t.status] || 'Upcoming';
    const formatLabel = { league: 'League', league_knockout: 'League + Knockout', knockout: 'Knockout', double_league: 'Double League' }[t.format] || t.format;

    // Determine champion for completed tournaments
    let championBanner = '';
    if (t.status === 'completed') {
      const champion = _getTournamentChampion(t);
      if (champion) {
        const initials = champion.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
        championBanner = `<div class="trn-champion-banner">
          <div class="trn-champion-trophy">🏆</div>
          <div>
            <div class="trn-champion-label">Champion</div>
            <div class="trn-champion-name">${champion}</div>
          </div>
          <div class="trn-champion-avatar">${initials}</div>
        </div>`;
      }
    }

    return `<div class="trn-card" onclick="openTournamentDetail('${t.id}')">
      ${championBanner}
      <div class="trn-card-header">
        <div>
          <div class="trn-card-title">${t.name}</div>
          <div class="trn-card-meta">${formatLabel} · ${t.overs} overs${t.venue ? ' · ' + t.venue : ''}${t.startDate ? ' · ' + new Date(t.startDate).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : ''}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="trn-status-badge ${statusCls}">${statusLabel}</span>
          <button class="card-delete-btn" onclick="event.stopPropagation();confirmDeleteTournament('${t.id}','${t.name.replace(/'/g,"\\'")}')">🗑</button>
        </div>
      </div>
      <div class="trn-teams-row">
        ${t.teams.map(tm => {
          const initials = tm.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase();
          return `<span class="trn-team-chip"><span class="trn-team-chip-avatar">${initials}</span>${tm.name}</span>`;
        }).join('')}
      </div>
      <div style="display:flex;gap:16px;font-size:12px;color:#718096">
        <span>👥 ${t.teams.length} teams</span>
        <span>🎯 ${(t.fixtures.league||[]).length + (t.fixtures.knockout||[]).length} fixtures</span>
        <span>✅ ${t.matchIds?.length || 0} played</span>
      </div>
    </div>`;
  }).join('');
}

function confirmDeleteTournament(id, name) {
  if (!confirm(`Delete "${name}"? All tournament data will be lost.`)) return;
  DB.tournaments = DB.tournaments.filter(t => t.id !== id);
  DB.save();
  renderTournamentList();
  showToast(`Tournament deleted`);
}

// Determine champion: for knockout/league_knockout use final winner; for league use points table top
function _getTournamentChampion(t) {
  if (!t || t.status !== 'completed') return null;

  // For knockout formats, find the last completed knockout fixture winner
  const koFixtures = (t.fixtures.knockout || []).filter(f => f.matchId);
  if (koFixtures.length) {
    const lastKo = koFixtures[koFixtures.length - 1];
    const m = DB.getMatch(lastKo.matchId);
    if (m?.result && m.result.includes(' won')) {
      return m.result.split(' won')[0];
    }
  }

  // For league format, top of points table
  const table = calcPointsTable(t);
  if (table.length && table[0].P > 0) return table[0].name;

  return null;
}

// ---- Tournament Detail ----
function openTournamentDetail(id) {
  _activeTournamentId = id;
  const t = DB.getTournament(id);
  if (!t) return;
  document.getElementById('trnDetailTitle').textContent = `🏆 ${t.name}`;
  _renderTournamentDetail(t, 'points');
  openModal('tournamentDetailModal');
}

function _renderTournamentDetail(t, activeTab) {
  const body = document.getElementById('trnDetailBody');
  const tabs = ['points', 'fixtures', 'bracket', 'teams'];
  const tabLabels = { points: '📊 Points Table', fixtures: '📅 Fixtures', bracket: '🏆 Bracket', teams: '👥 Teams' };

  let html = `<div class="trn-tabs">
    ${tabs.map(tab => `<button class="trn-tab${tab === activeTab ? ' active' : ''}" onclick="_renderTournamentDetail(DB.getTournament('${t.id}'),'${tab}')">${tabLabels[tab]}</button>`).join('')}
  </div>`;

  if (activeTab === 'points') html += _renderPointsTable(t);
  else if (activeTab === 'fixtures') html += _renderFixtures(t);
  else if (activeTab === 'bracket') html += _renderBracket(t);
  else if (activeTab === 'teams') html += _renderTournamentTeams(t);

  body.innerHTML = html;
}

function _renderPointsTable(t) {
  const rows = calcPointsTable(t);
  const playoffCutoff = t.format === 'league_knockout' ? (t.playoffTeams || 4) : 0;

  let html = `<div style="overflow-x:auto">
    <table class="points-table">
      <thead><tr>
        <th>#</th><th>Team</th><th>P</th><th>W</th><th>L</th><th>T</th><th>NR</th><th>Pts</th><th>NRR</th>
      </tr></thead><tbody>`;

  rows.forEach((r, i) => {
    const isQualified = playoffCutoff > 0 && i < playoffCutoff;
    const isEliminated = playoffCutoff > 0 && i >= playoffCutoff && r.P > 0;
    const nrrCls = r.NRR >= 0 ? 'pts-nrr-pos' : 'pts-nrr-neg';
    const nrrSign = r.NRR >= 0 ? '+' : '';
    const nrrBarWidth = Math.min(Math.abs(r.NRR) * 20, 60);
    const rowCls = isQualified ? 'qualified' : isEliminated ? 'eliminated' : '';

    html += `<tr class="${rowCls}">
      <td class="pts-rank">${i+1}</td>
      <td class="pts-team">${r.name}${isQualified ? ' <span style="font-size:10px;color:#48bb78">✓ Q</span>' : ''}</td>
      <td>${r.P}</td><td>${r.W}</td><td>${r.L}</td><td>${r.T}</td><td>${r.NR}</td>
      <td><strong>${r.Pts}</strong></td>
      <td>
        <div class="nrr-bar-wrap">
          <div class="nrr-bar ${r.NRR >= 0 ? 'pos' : 'neg'}" style="width:${nrrBarWidth}px"></div>
          <span class="${nrrCls}">${nrrSign}${r.NRR.toFixed(3)}</span>
        </div>
      </td>
    </tr>`;
  });

  html += `</tbody></table></div>`;

  if (playoffCutoff > 0) {
    html += `<div style="margin-top:12px;font-size:12px;color:#718096;display:flex;gap:16px">
      <span><span style="color:#48bb78;font-weight:700">✓ Q</span> = Qualified for playoffs</span>
      <span style="color:#e53e3e">Red border = Eliminated</span>
    </div>`;
  }

  // NRR explanation
  html += `<div style="margin-top:16px;background:rgba(102,126,234,0.08);border-radius:10px;padding:12px 16px;font-size:12px;color:#4a5568">
    <strong>NRR Formula:</strong> (Runs scored ÷ Overs faced) − (Runs conceded ÷ Overs bowled). Higher is better.
  </div>`;

  return html;
}

function _renderFixtures(t) {
  const allFixtures = [...(t.fixtures.league || []), ...(t.fixtures.knockout || [])];
  if (!allFixtures.length) return '<div class="empty-state">No fixtures generated.</div>';

  const groups = {};
  allFixtures.forEach(f => {
    const key = f.round ? `Round ${f.round}` : 'Knockout';
    if (!groups[key]) groups[key] = [];
    groups[key].push(f);
  });

  let html = '';
  Object.entries(groups).forEach(([groupName, fixtures]) => {
    html += `<div class="fixture-group"><div class="fixture-group-title">${groupName}</div>`;
    fixtures.forEach(f => {
      const match = f.matchId ? DB.getMatch(f.matchId) : null;
      const isLive = match?.status === 'live';
      const isDone = match?.status === 'completed';

      let rightHtml = '';
      if (isDone) {
        const inn1 = match.innings[0];
        const inn2 = match.innings[1];
        rightHtml = `
          <div class="fixture-result">${match.result || 'Completed'}</div>
          <div class="fixture-score">${inn1 ? inn1.battingTeam+': '+inn1.runs+'/'+inn1.wickets : ''}</div>
          ${inn2 ? `<div class="fixture-score">${inn2.battingTeam}: ${inn2.runs}/${inn2.wickets}</div>` : ''}
          <button class="btn btn-sm btn-outline" style="margin-top:6px" onclick="event.stopPropagation();openScorecard(DB.getMatch('${f.matchId}'))">📋 Scorecard</button>`;
      } else if (isLive) {
        rightHtml = `<button class="btn btn-sm btn-primary" onclick="resumeTournamentMatch('${t.id}')">▶ Resume</button>`;
      } else {
        rightHtml = `<button class="btn btn-sm btn-primary" onclick="startTournamentMatch('${t.id}','${f.id}')">▶ Start Match</button>`;
      }

      html += `<div class="fixture-card${isDone ? ' fixture-card-done' : ''}" ${isDone ? `onclick="openScorecard(DB.getMatch('${f.matchId}'))"` : ''}>
        <div class="fixture-teams">
          <span class="fixture-team">${f.teamA}</span>
          <span class="fixture-vs">vs</span>
          <span class="fixture-team">${f.teamB}</span>
        </div>
        <div style="text-align:right">${rightHtml}</div>
      </div>`;
    });
    html += '</div>';
  });
  return html;
}

function _renderBracket(t) {
  const koFixtures = t.fixtures.knockout || [];
  if (!koFixtures.length) {
    if (t.format === 'league') return '<div class="empty-state">No knockout stage in League format.</div>';
    return '<div class="empty-state">Knockout bracket will appear after league stage.</div>';
  }

  let html = '<div class="bracket-wrap"><div class="bracket">';
  html += '<div class="bracket-round"><div class="bracket-round-title">Knockout</div>';
  koFixtures.forEach(f => {
    const match = f.matchId ? DB.getMatch(f.matchId) : null;
    const winner = match?.result ? match.result.split(' won')[0] : null;
    html += `<div class="bracket-match">
      <div class="bracket-team ${winner === f.teamA ? 'winner' : ''}">
        <span>${f.teamA}</span>
        ${match?.innings[0] ? `<span class="bracket-score">${match.innings[0].battingTeam === f.teamA ? match.innings[0].runs+'/'+match.innings[0].wickets : match.innings[1]?.runs+'/'+match.innings[1]?.wickets}</span>` : ''}
      </div>
      <div class="bracket-team ${winner === f.teamB ? 'winner' : ''}">
        <span>${f.teamB}</span>
        ${match?.innings[1] ? `<span class="bracket-score">${match.innings[1].battingTeam === f.teamB ? match.innings[1].runs+'/'+match.innings[1].wickets : match.innings[0]?.runs+'/'+match.innings[0]?.wickets}</span>` : ''}
      </div>
    </div>`;
  });
  html += '</div></div></div>';
  return html;
}

function _renderTournamentTeams(t) {
  if (!t.teams.length) return '<div class="empty-state">No teams.</div>';
  let html = '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px">';
  t.teams.forEach(tm => {
    const savedTeam = tm.teamId ? DB.getTeam(tm.teamId) : null;
    const players = savedTeam ? savedTeam.players.map(id => DB.getPlayer(id)).filter(Boolean) : [];
    const captain = tm.captain ? DB.getPlayer(tm.captain) : null;
    const vc = tm.viceCaptain ? DB.getPlayer(tm.viceCaptain) : null;
    const initials = tm.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase();

    html += `<div class="trn-card" style="cursor:default">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
        <div style="width:48px;height:48px;border-radius:12px;background:linear-gradient(135deg,#667eea,#764ba2);display:flex;align-items:center;justify-content:center;color:#fff;font-size:18px;font-weight:800">${initials}</div>
        <div>
          <div style="font-weight:800;font-size:16px;color:#1a202c">${tm.name}</div>
          <div style="font-size:12px;color:#718096">${players.length} players</div>
        </div>
      </div>
      ${captain ? `<div style="font-size:12px;margin-bottom:6px"><span class="captain-badge">C</span> ${captain.name}</div>` : ''}
      ${vc ? `<div style="font-size:12px;margin-bottom:10px"><span class="vc-badge">VC</span> ${vc.name}</div>` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:5px">
        ${players.slice(0,8).map(p => `<span class="team-player-chip">${p.name}</span>`).join('')}
        ${players.length > 8 ? `<span class="team-player-chip">+${players.length-8}</span>` : ''}
      </div>
    </div>`;
  });
  html += '</div>';
  return html;
}

// ---- Tournament Match Scoring ----

// Called when user clicks "Start Match" on a fixture — show team picker first
function startTournamentMatch(tournamentId, fixtureId) {
  const t = DB.getTournament(tournamentId);
  if (!t) return;

  const allFixtures = [...(t.fixtures.league || []), ...(t.fixtures.knockout || [])];
  const fixture = allFixtures.find(f => f.id === fixtureId);
  if (!fixture) return;

  // Build team options from tournament teams
  const teamOptions = t.teams.map(tm =>
    `<option value="${tm.name}" data-teamid="${tm.teamId || ''}">${tm.name}</option>`
  ).join('');

  // Show a small picker modal
  const body = document.getElementById('trnDetailBody');
  const pickerHtml = `
    <div id="trnMatchPicker" style="background:rgba(102,126,234,0.06);border:1px solid rgba(102,126,234,0.2);border-radius:14px;padding:20px;margin-bottom:16px">
      <div style="font-size:13px;font-weight:700;color:#667eea;text-transform:uppercase;letter-spacing:1px;margin-bottom:14px">
        Select Teams for this Match
      </div>
      <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:12px;align-items:center;margin-bottom:16px">
        <div>
          <label style="font-size:11px;font-weight:700;color:#4a5568;text-transform:uppercase;letter-spacing:0.5px;display:block;margin-bottom:6px">Team A</label>
          <select id="trnPickTeamA" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:9px;font-size:13px;font-family:inherit;outline:none">
            ${teamOptions}
          </select>
        </div>
        <div style="font-size:13px;font-weight:700;color:#a0aec0;text-align:center;padding-top:20px">vs</div>
        <div>
          <label style="font-size:11px;font-weight:700;color:#4a5568;text-transform:uppercase;letter-spacing:0.5px;display:block;margin-bottom:6px">Team B</label>
          <select id="trnPickTeamB" style="width:100%;padding:9px 12px;border:1px solid #e2e8f0;border-radius:9px;font-size:13px;font-family:inherit;outline:none">
            ${teamOptions}
          </select>
        </div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="btn btn-outline btn-sm" onclick="document.getElementById('trnMatchPicker').remove()">Cancel</button>
        <button class="btn btn-primary btn-sm" onclick="_confirmTournamentMatchTeams('${tournamentId}','${fixtureId}')">Confirm & Start Match</button>
      </div>
    </div>`;

  // Pre-select the fixture's default teams
  body.insertAdjacentHTML('afterbegin', pickerHtml);

  // Pre-select defaults
  const selA = document.getElementById('trnPickTeamA');
  const selB = document.getElementById('trnPickTeamB');
  if (fixture.teamA) selA.value = fixture.teamA;
  // Default Team B to second team if same as A
  const bDefault = fixture.teamB !== fixture.teamA ? fixture.teamB : (t.teams[1]?.name || '');
  if (bDefault) selB.value = bDefault;
}

function _confirmTournamentMatchTeams(tournamentId, fixtureId) {
  const teamA = document.getElementById('trnPickTeamA')?.value;
  const teamB = document.getElementById('trnPickTeamB')?.value;

  if (!teamA || !teamB) { showToast('Select both teams'); return; }
  if (teamA === teamB) { showToast('Teams must be different'); return; }

  const t = DB.getTournament(tournamentId);
  if (!t) return;

  // Update fixture teams with user's selection
  const allFixtures = [...(t.fixtures.league || []), ...(t.fixtures.knockout || [])];
  const fixture = allFixtures.find(f => f.id === fixtureId);
  if (fixture) {
    fixture.teamA = teamA;
    fixture.teamB = teamB;
    // Update teamIds too
    const tmA = t.teams.find(tm => tm.name === teamA);
    const tmB = t.teams.find(tm => tm.name === teamB);
    fixture.teamAId = tmA?.teamId || null;
    fixture.teamBId = tmB?.teamId || null;
    DB.updateTournament(t);
  }

  // Store context for linking result back
  window._trnMatchContext = { tournamentId, fixtureId };

  closeAllModals();
  navigateTo('scoring');

  setTimeout(() => {
    openNewMatchModal();
    document.getElementById('matchTitleInput').value = `${teamA} vs ${teamB}`;
    document.getElementById('teamAInput').value = teamA;
    document.getElementById('teamBInput').value = teamB;
    document.getElementById('oversInput').value = t.overs;
    updateTossOptions();

    // Auto-load saved team squads if available
    const tmA = t.teams.find(tm => tm.name === teamA);
    const tmB = t.teams.find(tm => tm.name === teamB);
    if (tmA?.teamId) {
      document.getElementById('teamASelect').value = tmA.teamId;
      selectSavedTeam('A', tmA.teamId);
    }
    if (tmB?.teamId) {
      document.getElementById('teamBSelect').value = tmB.teamId;
      selectSavedTeam('B', tmB.teamId);
    }

    showToast(`Setting up: ${teamA} vs ${teamB}`);
  }, 150);
}

function resumeTournamentMatch(tournamentId) {
  closeAllModals();
  navigateTo('scoring');
}

// Called from completeMatch() in scoring.js to link result back to tournament
function onMatchCompleted(matchId) {
  if (!window._trnMatchContext) return;
  const { tournamentId, fixtureId } = window._trnMatchContext;
  window._trnMatchContext = null;

  const t = DB.getTournament(tournamentId);
  if (!t) return;

  // Find and update fixture
  const allFixtures = [...(t.fixtures.league || []), ...(t.fixtures.knockout || [])];
  const fixture = allFixtures.find(f => f.id === fixtureId);
  if (fixture) {
    fixture.matchId = matchId;
    fixture.status = 'completed';
  }

  // Add to tournament matchIds
  if (!t.matchIds) t.matchIds = [];
  if (!t.matchIds.includes(matchId)) t.matchIds.push(matchId);

  // Update tournament status
  const totalFixtures = allFixtures.length;
  const played = allFixtures.filter(f => f.matchId).length;
  t.status = played >= totalFixtures ? 'completed' : 'live';

  DB.updateTournament(t);
  showToast('Match result saved to tournament!');
}
