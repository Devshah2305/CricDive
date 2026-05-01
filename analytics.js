// ===== ANALYTICS ENGINE =====
function renderAnalytics() {
  renderAnalyticsOverview();
  renderAnalyticsCompare();
}

function renderAnalyticsOverview() {
  const panel = document.getElementById('analyticsOverview');
  const topBat = Stats.getTopBatsmen(5);
  const topBwl = Stats.getTopBowlers(5);
  const totals = Stats.globalTotals();

  let html = `<div class="analytics-grid">
    <div class="analytics-card">
      <div class="analytics-card-title">Top Run Scorers</div>
      <div class="bar-chart">`;

  if (!topBat.length) {
    html += '<div class="empty-state" style="padding:16px">No batting data yet.</div>';
  } else {
    const maxRuns = topBat[0].runs;
    topBat.forEach(({ player, runs }) => {
      const pct = maxRuns > 0 ? (runs / maxRuns) * 100 : 0;
      html += `<div class="bar-row">
        <div class="bar-label">${player.name}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        <div class="bar-val">${runs}</div>
      </div>`;
    });
  }

  html += `</div></div>
    <div class="analytics-card">
      <div class="analytics-card-title">Top Wicket Takers</div>
      <div class="bar-chart">`;

  if (!topBwl.length) {
    html += '<div class="empty-state" style="padding:16px">No bowling data yet.</div>';
  } else {
    const maxWkts = topBwl[0].wickets;
    topBwl.forEach(({ player, wickets }) => {
      const pct = maxWkts > 0 ? (wickets / maxWkts) * 100 : 0;
      html += `<div class="bar-row">
        <div class="bar-label">${player.name}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:linear-gradient(90deg,#e74c3c,#f39c12)"></div></div>
        <div class="bar-val">${wickets}</div>
      </div>`;
    });
  }

  html += `</div></div>
    <div class="analytics-card">
      <div class="analytics-card-title">Platform Totals</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:8px">
        <div class="profile-stat"><div class="profile-stat-val">${totals.runs}</div><div class="profile-stat-label">Total Runs</div></div>
        <div class="profile-stat"><div class="profile-stat-val">${totals.wickets}</div><div class="profile-stat-label">Wickets</div></div>
        <div class="profile-stat"><div class="profile-stat-val">${DB.matches.length}</div><div class="profile-stat-label">Matches</div></div>
        <div class="profile-stat"><div class="profile-stat-val">${DB.players.length}</div><div class="profile-stat-label">Players</div></div>
      </div>
  </div>`;

  panel.innerHTML = html;
}

function renderAnalyticsBatting() {
  const panel = document.getElementById('analyticsBatting');
  if (!DB.players.length) {
    panel.innerHTML = '<div class="empty-state">No players to analyse.</div>';
    return;
  }

  const rows = DB.players.map(p => ({
    player: p,
    innings: Stats.totalInnings(p),
    runs: Stats.totalRuns(p),
    avg: Stats.battingAverage(p),
    sr: Stats.strikeRate(p),
    hs: Stats.highScore(p),
    fifties: Stats.fifties(p),
    hundreds: Stats.hundreds(p)
  })).filter(r => r.innings > 0).sort((a, b) => b.runs - a.runs);

  if (!rows.length) {
    panel.innerHTML = '<div class="empty-state">No batting data yet. Complete some matches first.</div>';
    return;
  }

  let html = `<div class="tab-content">
    <table class="scorecard-table">
      <thead><tr><th>Player</th><th>Inn</th><th>Runs</th><th>Avg</th><th>SR</th><th>HS</th><th>50s</th><th>100s</th></tr></thead>
      <tbody>`;
  rows.forEach(r => {
    html += `<tr>
      <td><strong>${r.player.name}</strong></td>
      <td>${r.innings}</td><td>${r.runs}</td><td>${r.avg}</td>
      <td>${r.sr}</td><td>${r.hs}</td><td>${r.fifties}</td><td>${r.hundreds}</td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  panel.innerHTML = html;
}

function renderAnalyticsBowling() {
  const panel = document.getElementById('analyticsBowling');
  if (!DB.players.length) {
    panel.innerHTML = '<div class="empty-state">No players to analyse.</div>';
    return;
  }

  const rows = DB.players.map(p => ({
    player: p,
    wickets: Stats.totalWickets(p),
    avg: Stats.bowlingAverage(p),
    econ: Stats.economyRate(p),
    best: Stats.bestBowling(p)
  })).filter(r => r.wickets > 0).sort((a, b) => b.wickets - a.wickets);

  if (!rows.length) {
    panel.innerHTML = '<div class="empty-state">No bowling data yet. Complete some matches first.</div>';
    return;
  }

  let html = `<div class="tab-content">
    <table class="scorecard-table">
      <thead><tr><th>Player</th><th>Wickets</th><th>Avg</th><th>Economy</th><th>Best</th></tr></thead>
      <tbody>`;
  rows.forEach(r => {
    html += `<tr>
      <td><strong>${r.player.name}</strong></td>
      <td>${r.wickets}</td><td>${r.avg}</td><td>${r.econ}</td><td>${r.best}</td>
    </tr>`;
  });
  html += '</tbody></table></div>';
  panel.innerHTML = html;
}

function renderAnalyticsCompare() {
  const panel = document.getElementById('analyticsCompare');
  if (DB.players.length < 2) {
    panel.innerHTML = '<div class="empty-state">Add at least 2 players to compare.</div>';
    return;
  }

  const makeList = (slot) => DB.players.map(p => {
    const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const roleCls = { 'Batsman':'role-bat','Bowler':'role-bowl','All-Rounder':'role-all','Wicket-Keeper':'role-wk' }[p.role] || 'role-bat';
    return `<div class="cmp-player-row" data-id="${p.id}" onclick="selectComparePlayer(${slot},'${p.id}',this)">
      <div class="cmp-player-avatar">${initials}</div>
      <div class="cmp-player-info">
        <div class="cmp-player-name">${p.name}</div>
        <span class="role-badge ${roleCls}" style="font-size:9px">${p.role}</span>
      </div>
      <div class="cmp-player-check">✓</div>
    </div>`;
  }).join('');

  const html = `
  <div class="cmp-wrap">
    <div class="cmp-header">
      <span class="cmp-eyebrow">Head-to-Head</span>
      <h3 class="cmp-title">Compare Players</h3>
    </div>
    <div class="cmp-grid">
      <div class="cmp-slot">
        <div class="cmp-slot-label">Player 1</div>
        <div class="cmp-selected hidden" id="cmpSel1">
          <div class="cmp-sel-avatar" id="cmpAv1"></div>
          <span class="cmp-sel-name" id="cmpNm1"></span>
          <button class="cmp-clear" onclick="clearComparePlayer(1)">✕</button>
        </div>
        <div class="cmp-list" id="cmpList1">${makeList(1)}</div>
        <select id="compareP1" class="hidden" onchange="renderCompareResult()"></select>
      </div>
      <div class="cmp-vs">
        <div class="cmp-vs-line"></div>
        <div class="cmp-vs-badge">VS</div>
        <div class="cmp-vs-line"></div>
      </div>
      <div class="cmp-slot">
        <div class="cmp-slot-label">Player 2</div>
        <div class="cmp-selected hidden" id="cmpSel2">
          <div class="cmp-sel-avatar" id="cmpAv2"></div>
          <span class="cmp-sel-name" id="cmpNm2"></span>
          <button class="cmp-clear" onclick="clearComparePlayer(2)">✕</button>
        </div>
        <div class="cmp-list" id="cmpList2">${makeList(2)}</div>
        <select id="compareP2" class="hidden" onchange="renderCompareResult()"></select>
      </div>
    </div>
  </div>
  <div id="compareResult"></div>`;
  panel.innerHTML = html;
}

function selectComparePlayer(slot, playerId, card) {
  document.querySelectorAll(`#cmpList${slot} .cmp-player-row`).forEach(r => r.classList.remove('selected'));
  card.classList.add('selected');
  const p = DB.getPlayer(playerId);
  const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
  document.getElementById(`cmpAv${slot}`).textContent = initials;
  document.getElementById(`cmpNm${slot}`).textContent = p.name;
  document.getElementById(`cmpSel${slot}`).classList.remove('hidden');
  const sel = document.getElementById(`compareP${slot}`);
  sel.innerHTML = DB.players.map(pl => `<option value="${pl.id}"${pl.id===playerId?' selected':''}>${pl.name}</option>`).join('');
  sel.value = playerId;

  renderCompareResult();

  // Auto-scroll to result when both players are selected
  const p1 = document.getElementById('compareP1')?.value;
  const p2 = document.getElementById('compareP2')?.value;
  if (p1 && p2 && p1 !== p2) {
    setTimeout(() => {
      const result = document.getElementById('compareResult');
      if (result) result.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
  }
}

function clearComparePlayer(slot) {
  document.querySelectorAll(`#cmpList${slot} .cmp-player-row`).forEach(r => r.classList.remove('selected'));
  document.getElementById(`cmpSel${slot}`).classList.add('hidden');
  document.getElementById(`compareP${slot}`).value = '';
  document.getElementById('compareResult').innerHTML = '';
}

function renderCompareResult() {
  const p1id = document.getElementById('compareP1')?.value;
  const p2id = document.getElementById('compareP2')?.value;
  const result = document.getElementById('compareResult');
  if (!result) return;
  if (!p1id || !p2id || p1id === p2id) {
    result.innerHTML = '';
    return;
  }

  const p1 = DB.getPlayer(p1id);
  const p2 = DB.getPlayer(p2id);
  const s1 = Stats.getPlayerSummary(p1);
  const s2 = Stats.getPlayerSummary(p2);

  const i1 = p1.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase();
  const i2 = p2.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase();

  // Helper: dual bar chart row
  const dualBar = (label, v1, v2, max, color1, color2) => {
    const pct1 = max > 0 ? Math.min((v1 / max) * 100, 100) : 0;
    const pct2 = max > 0 ? Math.min((v2 / max) * 100, 100) : 0;
    return `<div class="cmp-chart-row">
      <div class="cmp-chart-label">${label}</div>
      <div class="cmp-chart-bars">
        <div class="cmp-bar-wrap cmp-bar-left">
          <span class="cmp-bar-val">${v1}</span>
          <div class="cmp-bar-track">
            <div class="cmp-bar-fill" style="width:${pct1}%;background:${color1}"></div>
          </div>
        </div>
        <div class="cmp-bar-wrap cmp-bar-right">
          <div class="cmp-bar-track">
            <div class="cmp-bar-fill" style="width:${pct2}%;background:${color2}"></div>
          </div>
          <span class="cmp-bar-val">${v2}</span>
        </div>
      </div>
    </div>`;
  };

  // Helper: radial/donut style stat
  const radialStat = (label, v1, v2, max, unit='') => {
    const pct1 = max > 0 ? Math.min((v1/max)*100,100) : 0;
    const pct2 = max > 0 ? Math.min((v2/max)*100,100) : 0;
    const r = 28, circ = 2 * Math.PI * r;
    const dash1 = (pct1/100)*circ;
    const dash2 = (pct2/100)*circ;
    const better1 = v1 > v2;
    const better2 = v2 > v1;
    return `<div class="cmp-radial-card">
      <div class="cmp-radial-label">${label}</div>
      <div class="cmp-radial-row">
        <div class="cmp-radial-item${better1?' cmp-radial-winner':''}">
          <svg width="72" height="72" viewBox="0 0 72 72">
            <circle cx="36" cy="36" r="${r}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="6"/>
            <circle cx="36" cy="36" r="${r}" fill="none" stroke="#667eea" stroke-width="6"
              stroke-dasharray="${dash1} ${circ}" stroke-dashoffset="${circ/4}" stroke-linecap="round"/>
            <text x="36" y="40" text-anchor="middle" fill="#fff" font-size="13" font-weight="800" font-family="Merriweather,serif">${v1}${unit}</text>
          </svg>
          <div class="cmp-radial-name">${p1.name.split(' ')[0]}</div>
          ${better1?'<div class="cmp-radial-crown">👑</div>':''}
        </div>
        <div class="cmp-radial-item${better2?' cmp-radial-winner':''}">
          <svg width="72" height="72" viewBox="0 0 72 72">
            <circle cx="36" cy="36" r="${r}" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="6"/>
            <circle cx="36" cy="36" r="${r}" fill="none" stroke="#a78bfa" stroke-width="6"
              stroke-dasharray="${dash2} ${circ}" stroke-dashoffset="${circ/4}" stroke-linecap="round"/>
            <text x="36" y="40" text-anchor="middle" fill="#fff" font-size="13" font-weight="800" font-family="Merriweather,serif">${v2}${unit}</text>
          </svg>
          <div class="cmp-radial-name">${p2.name.split(' ')[0]}</div>
          ${better2?'<div class="cmp-radial-crown">👑</div>':''}
        </div>
      </div>
    </div>`;
  };

  // Max values for scaling
  const maxRuns = Math.max(s1.batting.runs, s2.batting.runs, 1);
  const maxHS   = Math.max(s1.batting.highScore, s2.batting.highScore, 1);
  const maxWkts = Math.max(s1.bowling.wickets, s2.bowling.wickets, 1);
  const maxAvg  = Math.max(s1.batting.average, s2.batting.average, 1);
  const maxSR   = Math.max(s1.batting.strikeRate, s2.batting.strikeRate, 1);
  const maxEcon = Math.max(s1.bowling.economy, s2.bowling.economy, 1);

  const html = `
  <div class="cmp-result-wrap">

    <!-- Player header -->
    <div class="cmp-result-header">
      <div class="cmp-result-player">
        <div class="cmp-result-avatar cmp-av-p1">${i1}</div>
        <div class="cmp-result-pname">${p1.name}</div>
        <div class="cmp-result-prole">${p1.role}</div>
      </div>
      <div class="cmp-result-vs">VS</div>
      <div class="cmp-result-player">
        <div class="cmp-result-avatar cmp-av-p2">${i2}</div>
        <div class="cmp-result-pname">${p2.name}</div>
        <div class="cmp-result-prole">${p2.role}</div>
      </div>
    </div>

    <!-- Section: Batting Radials -->
    <div class="cmp-section-title">🏏 Batting</div>
    <div class="cmp-radial-grid">
      ${radialStat('Batting Avg', s1.batting.average, s2.batting.average, maxAvg)}
      ${radialStat('Strike Rate', s1.batting.strikeRate, s2.batting.strikeRate, maxSR)}
      ${radialStat('High Score', s1.batting.highScore, s2.batting.highScore, maxHS)}
      ${radialStat('50s', s1.batting.fifties, s2.batting.fifties, Math.max(s1.batting.fifties, s2.batting.fifties, 1))}
    </div>

    <!-- Section: Runs bar chart -->
    <div class="cmp-section-title">📊 Runs Comparison</div>
    <div class="cmp-chart-legend">
      <span class="cmp-legend-dot" style="background:#667eea"></span><span>${p1.name}</span>
      <span class="cmp-legend-dot" style="background:#a78bfa;margin-left:16px"></span><span>${p2.name}</span>
    </div>
    <div class="cmp-chart-block">
      ${dualBar('Total Runs', s1.batting.runs, s2.batting.runs, maxRuns, '#667eea', '#a78bfa')}
      ${dualBar('High Score', s1.batting.highScore, s2.batting.highScore, maxHS, '#667eea', '#a78bfa')}
      ${dualBar('Innings', s1.batting.innings, s2.batting.innings, Math.max(s1.batting.innings, s2.batting.innings, 1), '#667eea', '#a78bfa')}
    </div>

    <!-- Section: Bowling Radials -->
    <div class="cmp-section-title">🎯 Bowling</div>
    <div class="cmp-radial-grid">
      ${radialStat('Wickets', s1.bowling.wickets, s2.bowling.wickets, maxWkts)}
      ${radialStat('Economy', s1.bowling.economy, s2.bowling.economy, maxEcon)}
      ${radialStat('Bowl Avg', s1.bowling.average, s2.bowling.average, Math.max(s1.bowling.average, s2.bowling.average, 1))}
    </div>

    <!-- Section: Bowling bar chart -->
    <div class="cmp-chart-block">
      ${dualBar('Wickets', s1.bowling.wickets, s2.bowling.wickets, maxWkts, '#667eea', '#a78bfa')}
      ${dualBar('Economy', s1.bowling.economy, s2.bowling.economy, maxEcon, '#667eea', '#a78bfa')}
    </div>

  </div>`;

  result.innerHTML = html;
}

function switchAnalyticsTab(tab, btn) {
  document.querySelectorAll('.analytics-tabs .tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  ['analyticsOverview', 'analyticsCompare'].forEach(id => {
    document.getElementById(id)?.classList.remove('active');
    document.getElementById(id)?.classList.add('hidden');
  });
  const map = { overview: 'analyticsOverview', compare: 'analyticsCompare' };
  const el = document.getElementById(map[tab]);
  if (el) { el.classList.remove('hidden'); el.classList.add('active'); }
}

// ---- Scorecard overlay (renders above all modals, used from tournament fixtures) ----
let _scorecardMatch = null;

function openScorecard(match) {
  if (!match) return;
  _scorecardMatch = match;
  window._currentSummaryMatch = match; // also store for PDF download

  document.getElementById('scorecardOverlayTitle').textContent = match.title;
  document.getElementById('scorecardOverlaySub').textContent =
    new Date(match.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  const body = document.getElementById('scorecardOverlayBody');
  let html = '';

  if (match.result) {
    html += `<div class="sc-result-pill">${match.result}</div>`;
  }

  match.innings.forEach((inn, i) => {
    if (!inn) return;
    const ordinal = i === 0 ? '1st' : '2nd';
    html += `<div class="sc-innings-block">
      <div class="sc-innings-header">
        <span class="sc-innings-label">${ordinal} Innings — ${inn.battingTeam}</span>
        <span>
          <span class="sc-innings-score">${inn.runs}/${inn.wickets}</span>
          <span class="sc-innings-overs">(${Math.floor(inn.balls/6)}.${inn.balls%6} ov)</span>
        </span>
      </div>
      <div class="sc-table-label">Batting</div>
      <div style="overflow-x:auto">
        <table class="scorecard-table">
          <thead><tr><th>Batter</th><th>Status</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead>
          <tbody>`;

    inn.battingOrder.forEach(pid => {
      const b = inn.batters[pid];
      if (!b) return;
      const p = DB.getPlayer(pid);
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
      const isCaptain = match.captains && match.captains[inn.battingTeam] === pid;
      html += `<tr>
        <td><strong>${p?.name || pid}${isCaptain ? ' <span style="color:#a78bfa;font-size:11px">(c)</span>' : ''}</strong></td>
        <td class="player-out">${b.dismissed ? b.dismissal : 'not out'}</td>
        <td><strong>${b.runs}</strong></td><td>${b.balls}</td>
        <td>${b.fours}</td><td>${b.sixes}</td><td>${sr}</td>
      </tr>`;
    });

    const extrasTotal = Object.values(inn.extras).reduce((s, v) => s + v, 0);
    html += `<tr class="sc-extras-row">
      <td colspan="2">Extras (W:${inn.extras.wide} NB:${inn.extras.noBall} B:${inn.extras.bye} LB:${inn.extras.legBye})</td>
      <td><strong>${extrasTotal}</strong></td><td colspan="4"></td>
    </tr>`;

    html += `</tbody></table></div>
      <div class="sc-table-label" style="margin-top:16px">Bowling</div>
      <div style="overflow-x:auto">
        <table class="scorecard-table">
          <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
          <tbody>`;

    Object.values(inn.bowlers).forEach(bwl => {
      const p = DB.getPlayer(bwl.playerId);
      const econ = bwl.balls > 0 ? (bwl.runs / (bwl.balls / 6)).toFixed(2) : '0.00';
      html += `<tr>
        <td><strong>${p?.name || bwl.playerId}</strong></td>
        <td>${bwl.overs}.${bwl.balls % 6}</td>
        <td>${bwl.maidens}</td>
        <td>${bwl.runs}</td>
        <td><strong>${bwl.wickets}</strong></td>
        <td>${econ}</td>
      </tr>`;
    });

    html += `</tbody></table></div></div>`;
  });

  body.innerHTML = html;
  document.getElementById('scorecardOverlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeScorecard() {
  document.getElementById('scorecardOverlay').classList.add('hidden');
  document.body.style.overflow = '';
}

function showMatchSummary(match) {
  // Store the match so PDF download uses the correct one
  window._currentSummaryMatch = match;

  // Show winner popup if match is completed
  if (match.status === 'completed' && match.result) {
    _showMatchWinnerPopup(match);
  } else {
    openScorecard(match);
  }
}

function _showMatchWinnerPopup(match) {
  const inn1 = match.innings[0];
  const inn2 = match.innings[1];

  // Build score summary
  let scoreHTML = '';
  if (inn1) {
    scoreHTML += `<div class="winner-score-row"><span class="winner-team-name">${inn1.battingTeam}</span><span class="winner-score">${inn1.runs}/${inn1.wickets}</span><span class="winner-overs">(${Math.floor(inn1.balls/6)}.${inn1.balls%6} ov)</span></div>`;
  }
  if (inn2) {
    scoreHTML += `<div class="winner-score-row"><span class="winner-team-name">${inn2.battingTeam}</span><span class="winner-score">${inn2.runs}/${inn2.wickets}</span><span class="winner-overs">(${Math.floor(inn2.balls/6)}.${inn2.balls%6} ov)</span></div>`;
  }

  document.getElementById('winnerPopupResult').textContent = match.result;
  document.getElementById('winnerPopupTitle').textContent = match.title;
  document.getElementById('winnerPopupScores').innerHTML = scoreHTML;

  openModal('matchWinnerModal');
}

function viewScorecardFromPopup() {
  closeAllModals();
  const match = window._currentSummaryMatch;
  if (match) openScorecard(match);
}

function goBackFromPopup() {
  closeAllModals();
  navigateTo('matches');
}

function shareToWhatsApp() {
  // Use the match currently being viewed, fall back to last match
  const match = window._currentSummaryMatch || window._scorecardMatch || DB.matches[DB.matches.length - 1];
  if (!match) { showToast('No match to download'); return; }

  generateScorecardPDF(match).then(pdfBlob => {
    const url = URL.createObjectURL(pdfBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${match.title.replace(/\s+/g, '_')}_Scorecard.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('📄 PDF downloaded!');
  }).catch(err => {
    console.error('PDF error:', err);
    showToast('Could not generate PDF — check browser console');
  });
}

async function generateScorecardPDF(match) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  // Color palette matching the website — dark theme
  const darkBg     = [ 26,  23,  48]; // #1a1730
  const purple     = [102, 126, 234]; // #667eea
  const deepPurple = [118,  75, 162]; // #764ba2
  const white      = [255, 255, 255];
  const lightText  = [167, 139, 250]; // #a78bfa muted purple
  const rowDark    = [ 36,  33,  64]; // slightly lighter than bg
  const green      = [ 72, 187, 120];
  const darkGray   = [ 45,  55,  72]; // #2d3748
  const midGray    = [113, 128, 150]; // #718096
  const lightBg    = [247, 250, 252]; // #f7fafc

  const pageW = doc.internal.pageSize.getWidth();

  // ── Full dark header band ─────────────────────────────────────
  doc.setFillColor(...darkBg);
  doc.rect(0, 0, pageW, 52, 'F');

  // Purple left accent bar
  doc.setFillColor(...purple);
  doc.rect(0, 0, 5, 52, 'F');

  // App name
  doc.setTextColor(...white);
  doc.setFontSize(22);
  doc.setFont(undefined, 'bold');
  doc.text('CricDive', 14, 20);

  // Tagline
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.setTextColor(...lightText);
  doc.text('Smart Cricket Analytics', 14, 29);

  // Match title (right-aligned)
  doc.setTextColor(...white);
  doc.setFontSize(13);
  doc.setFont(undefined, 'bold');
  const titleText = match.title.substring(0, 40);
  doc.text(titleText, pageW - 14, 20, { align: 'right' });

  // Date
  doc.setFontSize(9);
  doc.setFont(undefined, 'normal');
  doc.setTextColor(...lightText);
  doc.text(new Date(match.date).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric'
  }), pageW - 14, 29, { align: 'right' });

  let yPos = 62;

  // ── Result pill ───────────────────────────────────────────────
  if (match.result) {
    doc.setFillColor(...green);
    doc.roundedRect(14, yPos, pageW - 28, 13, 3, 3, 'F');
    doc.setTextColor(...white);
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    doc.text(`Result: ${match.result}`, pageW / 2, yPos + 9, { align: 'center' });
    yPos += 22;
  }

  // ── Innings ───────────────────────────────────────────────────
  match.innings.forEach((inn, i) => {
    if (!inn) return;

    // Innings header bar
    doc.setFillColor(...deepPurple);
    doc.roundedRect(14, yPos, pageW - 28, 11, 2, 2, 'F');
    doc.setTextColor(...white);
    doc.setFontSize(11);
    doc.setFont(undefined, 'bold');
    const ordinal = i === 0 ? '1st' : '2nd';
    doc.text(`${ordinal} Innings  —  ${inn.battingTeam}`, 19, yPos + 7.5);
    yPos += 14;

    // Score line
    doc.setTextColor(...darkGray);
    doc.setFontSize(18);
    doc.setFont(undefined, 'bold');
    doc.text(`${inn.runs}/${inn.wickets}`, 14, yPos + 6);
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(...midGray);
    doc.text(`(${Math.floor(inn.balls / 6)}.${inn.balls % 6} overs)`, 50, yPos + 6);
    yPos += 14;

    // Batting table
    const battingData = inn.battingOrder.slice(0, 9).reduce((rows, pid) => {
      const b = inn.batters[pid];
      if (!b || b.balls === 0) return rows;
      const p = DB.getPlayer(pid);
      const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(0) : '0';
      rows.push([
        (p?.name || 'Unknown').substring(0, 22),
        (b.dismissed ? b.dismissal : 'not out').substring(0, 14),
        b.runs, b.balls, b.fours, b.sixes, sr
      ]);
      return rows;
    }, []);

    doc.autoTable({
      startY: yPos,
      head: [['Batsman', 'Dismissal', 'R', 'B', '4s', '6s', 'SR']],
      body: battingData,
      theme: 'grid',
      headStyles: { fillColor: purple, textColor: white, fontSize: 9, fontStyle: 'bold', halign: 'center' },
      bodyStyles: { fontSize: 8.5, textColor: darkGray },
      alternateRowStyles: { fillColor: lightBg },
      columnStyles: {
        0: { cellWidth: 48, halign: 'left' },
        1: { cellWidth: 38, halign: 'left', fontSize: 8 },
        2: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 14, halign: 'center' },
        4: { cellWidth: 14, halign: 'center' },
        5: { cellWidth: 14, halign: 'center' },
        6: { cellWidth: 18, halign: 'center' }
      },
      margin: { left: 14, right: 14 }
    });
    yPos = doc.lastAutoTable.finalY + 8;

    // Bowling table
    const bowlingData = Object.values(inn.bowlers).slice(0, 7).map(bwl => {
      const p = DB.getPlayer(bwl.playerId);
      const econ = bwl.balls > 0 ? (bwl.runs / (bwl.balls / 6)).toFixed(2) : '0.00';
      return [
        (p?.name || 'Unknown').substring(0, 26),
        `${bwl.overs}.${bwl.balls % 6}`,
        bwl.maidens, bwl.runs, bwl.wickets, econ
      ];
    });

    doc.autoTable({
      startY: yPos,
      head: [['Bowler', 'O', 'M', 'R', 'W', 'Econ']],
      body: bowlingData,
      theme: 'grid',
      headStyles: { fillColor: deepPurple, textColor: white, fontSize: 9, fontStyle: 'bold', halign: 'center' },
      bodyStyles: { fontSize: 8.5, textColor: darkGray },
      alternateRowStyles: { fillColor: lightBg },
      columnStyles: {
        0: { cellWidth: 68, halign: 'left' },
        1: { cellWidth: 18, halign: 'center' },
        2: { cellWidth: 14, halign: 'center' },
        3: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
        4: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
        5: { cellWidth: 24, halign: 'center' }
      },
      margin: { left: 14, right: 14 }
    });
    yPos = doc.lastAutoTable.finalY + 14;

    if (yPos > 255 && i < match.innings.length - 1) {
      doc.addPage();
      yPos = 20;
    }
  });

  // ── Footer on every page ──────────────────────────────────────
  const totalPages = doc.internal.getNumberOfPages();
  for (let pg = 1; pg <= totalPages; pg++) {
    doc.setPage(pg);
    const pageH = doc.internal.pageSize.getHeight();
    doc.setFillColor(...purple);
    doc.rect(0, pageH - 10, pageW, 10, 'F');
    doc.setTextColor(...white);
    doc.setFontSize(8);
    doc.setFont(undefined, 'normal');
    doc.text('Powered by CricDive  |  Smart Cricket Analytics', pageW / 2, pageH - 3.5, { align: 'center' });
  }

  return doc.output('blob');
}
