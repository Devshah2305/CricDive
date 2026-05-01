// ===== SCORING ENGINE =====
let currentMatch = null;

function getCurrentInnings() {
  if (!currentMatch) return null;
  return currentMatch.innings[currentMatch.currentInnings];
}

function startMatch() {
  const title = document.getElementById('matchTitleInput').value.trim();
  const teamA = document.getElementById('teamAInput').value.trim();
  const teamB = document.getElementById('teamBInput').value.trim();
  const overs = parseInt(document.getElementById('oversInput').value);
  const tossWonBy = document.getElementById('tossWonBy').value;
  const tossElected = document.getElementById('tossElected').value;

  const opener1 = document.querySelector('#opener1Picker .squad-player-card.selected')?.dataset?.id;
  const opener2 = document.querySelector('#opener2Picker .squad-player-card.selected')?.dataset?.id;
  
  // Check if 12-ball over is enabled
  const isTwelveBall = document.getElementById('twelveBallOverToggle')?.checked || false;
  let bowler, bowler2;
  
  if (isTwelveBall) {
    bowler = document.querySelector('#bowler1Picker .squad-player-card.selected')?.dataset?.id;
    bowler2 = document.querySelector('#bowler2Picker .squad-player-card.selected')?.dataset?.id;
    if (!bowler || !bowler2) { showToast('Select both bowlers for 12-ball over'); return; }
    if (bowler === bowler2) { showToast('Bowlers must be different players'); return; }
  } else {
    bowler = document.querySelector('#bowlerPicker .squad-player-card.selected')?.dataset?.id;
    if (!bowler) { showToast('Select the opening bowler'); return; }
  }

  if (!opener1 || !opener2) { showToast('Select both opening batters'); return; }
  if (opener1 === opener2) { showToast('Openers must be different players'); return; }

  const battingTeam = tossElected === 'bat' ? tossWonBy : (tossWonBy === teamA ? teamB : teamA);
  const bowlingTeam = battingTeam === teamA ? teamB : teamA;

  // Collect squads
  const battingIsA = battingTeam === teamA;
  const teamASquad = [...document.querySelectorAll('#squadSelectorA .squad-player-card.selected')].map(r => r.dataset.id);
  const teamBSquad = [...document.querySelectorAll('#squadSelectorB .squad-player-card.selected')].map(r => r.dataset.id);
  const battingSquad = battingIsA ? teamASquad : teamBSquad;
  const bowlingSquad = battingIsA ? teamBSquad : teamASquad;

  // Playing XI from step 3 batting selector
  const playingXI = [...document.querySelectorAll('#battingTeamPlayers .squad-player-card.selected')].map(r => r.dataset.id);

  const matchConfig = { title, teamA, teamB, overs, tossWonBy, tossElected, battingTeam, bowlingTeam };
  currentMatch = createMatch(matchConfig);
  // Store squads on match for later use
  currentMatch.teamASquad = teamASquad;
  currentMatch.teamBSquad = teamBSquad;
  currentMatch.battingSquad = battingSquad;
  currentMatch.bowlingSquad = bowlingSquad;

  const inn = getCurrentInnings();
  inn.batters[opener1] = createBatterStats(opener1);
  inn.batters[opener2] = createBatterStats(opener2);
  // Build batting order: openers first, then rest of playing XI
  inn.battingOrder = [opener1, opener2, ...playingXI.filter(id => id !== opener1 && id !== opener2)];
  inn.nextBatterIndex = 2;
  inn.currentBatter1 = opener1;
  inn.currentBatter2 = opener2;
  inn.onStrike = opener1;
  inn.maxWickets = Math.max(inn.battingOrder.length - 1, 1);

  // Setup bowling
  inn.isTwelveBallOver = isTwelveBall;
  inn.bowlers[bowler] = createBowlerStats(bowler);
  inn.currentBowler = bowler;
  
  if (isTwelveBall) {
    inn.bowlers[bowler2] = createBowlerStats(bowler2);
    inn.currentBowler2 = bowler2;
    inn.activeBowlerInTwelveBall = 1;
  }

  currentMatch = DB.addMatch(currentMatch);
  DB.activeMatch = currentMatch;
  DB.save();

  // Store captain & keeper
  currentMatch.captains = {
    [battingTeam]: document.getElementById('battingCaptainSelect').value || null,
    [bowlingTeam]: document.getElementById('bowlingCaptainSelect').value || null,
  };
  currentMatch.keepers = {
    [battingTeam]: document.getElementById('battingKeeperSelect').value || null,
    [bowlingTeam]: document.getElementById('bowlingKeeperSelect').value || null,
  };

  // Auto-save teams if they don't exist yet
  DB.ensureTeamByName(teamA, teamASquad);
  DB.ensureTeamByName(teamB, teamBSquad);
  renderTeamsGrid();
  updateDashboard();

  closeAllModals();
  showScoringUI();
  updateScoreboard();
  showToast(`Match started: ${title}${isTwelveBall ? ' (12-Ball Over Mode)' : ''}`);
}

function addDelivery(runs) {
  const inn = getCurrentInnings();
  if (!inn) return;

  const batter = inn.onStrike;
  
  // Determine active bowler (for 12-ball overs - alternates every ball)
  let bowler = inn.currentBowler;
  if (inn.isTwelveBallOver) {
    const legalBalls = inn.currentOver.filter(b => !['Wd', 'NB'].includes(b.label)).length;
    // Alternate: odd balls (1,3,5,7,9,11) = bowler1, even balls (2,4,6,8,10,12) = bowler2
    if (legalBalls % 2 === 1) {
      bowler = inn.currentBowler2;
      inn.activeBowlerInTwelveBall = 2;
    } else {
      bowler = inn.currentBowler;
      inn.activeBowlerInTwelveBall = 1;
    }
  }

  inn.batters[batter].runs += runs;
  inn.batters[batter].balls += 1;
  if (runs === 4) inn.batters[batter].fours += 1;
  if (runs === 6) inn.batters[batter].sixes += 1;

  inn.bowlers[bowler].runs += runs;
  inn.bowlers[bowler].balls += 1;
  inn.runs += runs;
  inn.balls += 1;

  const ballLabel = runs === 0 ? '•' : String(runs);
  const ballClass = runs === 4 ? 'four' : runs === 6 ? 'six' : '';
  inn.currentOver.push({ label: ballLabel, class: ballClass, runs, bowler });

  addCommentary(inn, runs, batter, bowler, null);

  if (runs % 2 === 1) rotateStrike(inn);

  const overComplete = checkOverComplete(inn);
  syncMatch();
  updateScoreboard();

  // Check if target chased (2nd innings / super over)
  if (inn.target && inn.runs >= inn.target) {
    endInnings();
    return;
  }

  if (overComplete === 'innings_end') {
    endInnings();
  } else if (overComplete) {
    promptNewBowler();
  }
}

function addExtra(type) {
  const inn = getCurrentInnings();
  if (!inn) return;

  // Resolve active bowler (same logic as addDelivery for 12-ball mode)
  let bowler = inn.currentBowler;
  if (inn.isTwelveBallOver) {
    const legalBalls = inn.currentOver.filter(b => !['Wd', 'NB'].includes(b.label)).length;
    if (legalBalls % 2 === 1) {
      bowler = inn.currentBowler2;
      inn.activeBowlerInTwelveBall = 2;
    } else {
      bowler = inn.currentBowler;
      inn.activeBowlerInTwelveBall = 1;
    }
  }

  inn.extras[type] += 1;
  inn.runs += 1;

  if (type === 'wide') {
    inn.bowlers[bowler].runs += 1;
    inn.bowlers[bowler].wides += 1;
    inn.currentOver.push({ label: 'Wd', class: 'wide', runs: 1 });
    addCommentary(inn, 0, inn.onStrike, bowler, 'Wide ball');
  } else if (type === 'noBall') {
    inn.bowlers[bowler].runs += 1;
    inn.bowlers[bowler].noBalls += 1;
    inn.balls += 1; // no ball counts as legal for batter
    inn.currentOver.push({ label: 'NB', class: 'noball', runs: 1 });
    addCommentary(inn, 0, inn.onStrike, bowler, 'No ball');
  } else {
    // bye / leg bye — counts as legal delivery
    inn.bowlers[bowler].balls += 1;
    inn.balls += 1;
    inn.currentOver.push({ label: type === 'bye' ? 'B' : 'LB', class: '', runs: 1 });
    addCommentary(inn, 0, inn.onStrike, bowler, type === 'bye' ? 'Bye' : 'Leg bye');
    checkOverComplete(inn);
  }

  syncMatch();
  updateScoreboard();
}

function openWicketModal() {
  const inn = getCurrentInnings();
  if (!inn) return;

  // Populate hidden batterOut select with current batters
  const batterOutSel = document.getElementById('batterOut');
  batterOutSel.innerHTML = '<option value="">—</option>';
  [inn.currentBatter1, inn.currentBatter2].forEach(pid => {
    if (!pid) return;
    const p = DB.getPlayer(pid);
    if (p) batterOutSel.innerHTML += `<option value="${pid}">${p.name}</option>`;
  });

  // Build batter-out cards
  const batterCards = document.getElementById('wicketBatterCards');
  batterCards.innerHTML = '';
  [inn.currentBatter1, inn.currentBatter2].forEach(pid => {
    if (!pid) return;
    const p = DB.getPlayer(pid);
    if (!p) return;
    const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const card = document.createElement('div');
    card.className = 'wicket-batter-card';
    card.dataset.id = pid;
    card.innerHTML = `<div class="wicket-batter-avatar">${initials}</div><div class="wicket-batter-name">${p.name}</div>`;
    card.addEventListener('click', () => {
      batterCards.querySelectorAll('.wicket-batter-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      // Set value on the select that has options
      batterOutSel.value = pid;
    });
    batterCards.appendChild(card);
  });

  // Auto-select striker
  const strikerCard = batterCards.querySelector(`[data-id="${inn.onStrike}"]`);
  if (strikerCard) {
    strikerCard.classList.add('selected');
    batterOutSel.value = inn.onStrike;
  }

  // Reset dismissal chips
  document.querySelectorAll('.dismissal-chip').forEach(c => c.classList.remove('active'));
  const firstChip = document.querySelector('.dismissal-chip[data-val="Bowled"]');
  if (firstChip) { firstChip.classList.add('active'); document.getElementById('dismissalType').value = 'Bowled'; }

  // Reset runs chips
  document.querySelectorAll('.wicket-run-chip').forEach(c => c.classList.remove('active'));
  const zeroChip = document.querySelector('.wicket-run-chip[data-val="0"]');
  if (zeroChip) { zeroChip.classList.add('active'); document.getElementById('wicketRuns').value = '0'; }

  // Populate caught-by picker
  const bowlingSquadIds = currentMatch.bowlingSquad || [];
  const bowlingPlayers = bowlingSquadIds.map(id => DB.getPlayer(id)).filter(Boolean);
  _buildPickerFromPlayers('caughtByPicker', bowlingPlayers);
  document.getElementById('caughtBySection').classList.add('hidden');

  // Populate run-out picker (same fielding team)
  _buildPickerFromPlayers('runOutByPicker', bowlingPlayers);
  document.getElementById('runOutBySection').classList.add('hidden');

  openModal('wicketModal');
}

function selectDismissal(chip) {
  document.querySelectorAll('.dismissal-chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  const val = chip.dataset.val;
  document.getElementById('dismissalType').value = val;
  document.getElementById('caughtBySection').classList.toggle('hidden', val !== 'Caught');
  document.getElementById('runOutBySection').classList.toggle('hidden', val !== 'Run Out');
}

function selectWicketRuns(chip) {
  document.querySelectorAll('.wicket-run-chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  document.getElementById('wicketRuns').value = chip.dataset.val;
}

function onDismissalTypeChange() {
  const type = document.getElementById('dismissalType').value;
  document.getElementById('caughtBySection').classList.toggle('hidden', type !== 'Caught');
}

// Step 2 of wicket flow — show next batter picker
function proceedToNextBatter() {
  const inn = getCurrentInnings();
  if (!inn) return;

  const batterOutId = document.getElementById('batterOut').value;
  if (!batterOutId) { showToast('Select the batter who got out'); return; }

  const maxWickets = inn.maxWickets ?? Math.max((inn.battingOrder?.length || 11) - 1, 1);
  const isLastWicket = inn.wickets + 1 >= maxWickets;

  const nextBatters = inn.battingOrder.filter(pid => {
    if (inn.batters[pid]?.dismissed) return false;
    if (pid === inn.currentBatter1 || pid === inn.currentBatter2) return false;
    return true;
  }).map(id => DB.getPlayer(id)).filter(Boolean);

  // Close wicket modal, open next batter modal
  document.getElementById('wicketModal').classList.add('hidden');
  document.getElementById('nextBatterModal').classList.remove('hidden');

  const picker = document.getElementById('nextBatterPicker');
  const lastNote = document.getElementById('lastWicketNote');
  const confirmBtn = document.getElementById('confirmNextBatterBtn');

  if (isLastWicket || !nextBatters.length) {
    picker.innerHTML = '';
    picker.style.display = 'none';
    lastNote.classList.remove('hidden');
    confirmBtn.textContent = 'Record & End Innings';
  } else {
    lastNote.classList.add('hidden');
    picker.style.display = '';
    confirmBtn.textContent = 'Confirm Wicket';
    _buildPickerFromPlayers('nextBatterPicker', nextBatters);
  }
}

function recordWicket() {
  const inn = getCurrentInnings();
  if (!inn) return;

  const dismissalType = document.getElementById('dismissalType').value;
  const batterOutId = document.getElementById('batterOut').value;
  const runs = parseInt(document.getElementById('wicketRuns').value) || 0;

  if (!batterOutId) { showToast('Select the batter who got out'); return; }

  // Read next batter from card picker
  const maxWickets = inn.maxWickets ?? Math.max((inn.battingOrder?.length || 11) - 1, 1);
  const isLastWicket = inn.wickets + 1 >= maxWickets;
  const nextBatterCard = document.querySelector('#nextBatterPicker .squad-player-card.selected');
  const nextBatterId = nextBatterCard?.dataset?.id || null;

  // Validate: must select next batter unless it's the last wicket
  if (!isLastWicket && !nextBatterId) {
    showToast('Select the next batter');
    return;
  }
  // Determine active bowler (for 12-ball overs - alternates every ball)
  let bowler = inn.currentBowler;
  if (inn.isTwelveBallOver) {
    const legalBalls = inn.currentOver.filter(b => !['Wd', 'NB'].includes(b.label)).length;
    if (legalBalls % 2 === 1) {
      bowler = inn.currentBowler2;
      inn.activeBowlerInTwelveBall = 2;
    } else {
      bowler = inn.currentBowler;
      inn.activeBowlerInTwelveBall = 1;
    }
  }

  // Update batter
  inn.batters[batterOutId].dismissed = true;
  // Build dismissal string including fielder for Caught / Run Out
  let dismissalStr = dismissalType;
  if (dismissalType === 'Caught') {
    const caughtById = document.querySelector('#caughtByPicker .squad-player-card.selected')?.dataset?.id;
    if (!caughtById) { showToast('Select the fielder who caught it'); return; }
    const fielder = DB.getPlayer(caughtById);
    dismissalStr = `c ${fielder?.name || 'fielder'} b ${DB.getPlayer(bowler)?.name || 'bowler'}`;
    inn.batters[batterOutId].fielder = caughtById;
  } else if (dismissalType === 'Caught & Bowled') {
    dismissalStr = `c&b ${DB.getPlayer(bowler)?.name || 'bowler'}`;
  } else if (dismissalType === 'Run Out') {
    const runOutById = document.querySelector('#runOutByPicker .squad-player-card.selected')?.dataset?.id;
    if (!runOutById) { showToast('Select the fielder who ran them out'); return; }
    const fielder = DB.getPlayer(runOutById);
    dismissalStr = `run out (${fielder?.name || 'fielder'})`;
    inn.batters[batterOutId].fielder = runOutById;
  }
  inn.batters[batterOutId].dismissal = dismissalStr;
  inn.batters[batterOutId].balls += 1;
  if (runs > 0) {
    inn.batters[batterOutId].runs += runs;
    inn.runs += runs;
  }

  // Update bowler
  inn.bowlers[bowler].wickets += 1;
  inn.bowlers[bowler].balls += 1;
  inn.bowlers[bowler].runs += runs;
  inn.balls += 1;
  inn.wickets += 1;

  inn.currentOver.push({ label: runs > 0 ? `W+${runs}` : 'W', class: 'wicket', runs, bowler });
  addCommentary(inn, runs, batterOutId, bowler, `WICKET! ${dismissalType}`);

  // Replace batter
  if (batterOutId === inn.currentBatter1) {
    inn.currentBatter1 = nextBatterId || null;
    if (nextBatterId) inn.onStrike = nextBatterId;
  } else {
    inn.currentBatter2 = nextBatterId || null;
    if (nextBatterId) inn.onStrike = nextBatterId;
  }

  if (nextBatterId && !inn.batters[nextBatterId]) {
    inn.batters[nextBatterId] = createBatterStats(nextBatterId);
  }

  if (runs % 2 === 1) rotateStrike(inn);

  // Check over complete BEFORE innings end
  const overComplete = checkOverComplete(inn);

  // All out?
  if (inn.wickets >= maxWickets) {
    closeAllModals();
    syncMatch();
    updateScoreboard();
    endInnings();
    return;
  }

  closeAllModals();
  syncMatch();
  updateScoreboard();

  // Target chased?
  if (inn.target && inn.runs >= inn.target) {
    endInnings();
    return;
  }

  // Over complete?
  if (overComplete === 'innings_end') {
    endInnings();
  } else if (overComplete) {
    promptNewBowler();
  }
}

function undoDelivery() {
  const inn = getCurrentInnings();
  if (!inn || !inn.currentOver.length) { showToast('Nothing to undo'); return; }

  const last = inn.currentOver.pop();
  inn.runs = Math.max(0, inn.runs - last.runs);

  if (!['Wd'].includes(last.label)) {
    inn.balls = Math.max(0, inn.balls - 1);
    const bowler = inn.currentBowler;
    if (inn.bowlers[bowler]) {
      inn.bowlers[bowler].balls = Math.max(0, inn.bowlers[bowler].balls - 1);
      inn.bowlers[bowler].runs = Math.max(0, inn.bowlers[bowler].runs - last.runs);
    }
  }

  if (inn.commentary.length) inn.commentary.pop();
  syncMatch();
  updateScoreboard();
  showToast('Last delivery undone');
}

function rotateStrike(inn) {
  if (inn.currentBatter1 && inn.currentBatter2) {
    inn.onStrike = inn.onStrike === inn.currentBatter1 ? inn.currentBatter2 : inn.currentBatter1;
  }
}

function checkOverComplete(inn) {
  const legalBalls = inn.currentOver.filter(b => !['Wd', 'NB'].includes(b.label)).length;
  const ballsPerOver = inn.isTwelveBallOver ? 12 : 6;
  
  if (legalBalls >= ballsPerOver) {
    // Check maiden
    const overRuns = inn.currentOver.reduce((s, b) => s + b.runs, 0);
    
    if (inn.isTwelveBallOver) {
      if (overRuns === 0) {
        inn.bowlers[inn.currentBowler].maidens += 1;
        inn.bowlers[inn.currentBowler2].maidens += 1;
      }
      inn.bowlers[inn.currentBowler].overs += 1;
      inn.bowlers[inn.currentBowler2].overs += 1;
    } else {
      if (overRuns === 0) inn.bowlers[inn.currentBowler].maidens += 1;
      inn.bowlers[inn.currentBowler].overs += 1;
    }
    
    inn.overHistory.push([...inn.currentOver]);
    inn.currentOver = [];
    inn.activeBowlerInTwelveBall = 1;
    rotateStrike(inn);

    // In 12-ball mode each overHistory entry = 2 overs (both bowlers bowl 1 each)
    const oversCompleted = inn.isTwelveBallOver
      ? inn.overHistory.length * 2
      : inn.overHistory.length;

    if (oversCompleted >= inn.overs) {
      return 'innings_end';
    }

    showToast('Over complete! Select new bowler(s).');
    return true;
  }
  return false; // over not complete
}

function endOver() {
  const inn = getCurrentInnings();
  if (!inn) return;
  if (inn.currentOver.length === 0) { showToast('No balls bowled in this over'); return; }
  const overRuns = inn.currentOver.reduce((s, b) => s + b.runs, 0);
  if (overRuns === 0) inn.bowlers[inn.currentBowler].maidens += 1;
  inn.bowlers[inn.currentBowler].overs += 1;
  inn.overHistory.push([...inn.currentOver]);
  inn.currentOver = [];
  rotateStrike(inn);
  syncMatch();
  updateScoreboard();

  // All overs done — end innings
  const oversCompleted = inn.isTwelveBallOver
    ? inn.overHistory.length * 2
    : inn.overHistory.length;

  if (oversCompleted >= inn.overs) {
    endInnings();
  } else {
    promptNewBowler();
  }
}

function promptNewBowler() {
  const inn = getCurrentInnings();
  if (!inn) return;

  const lastBowler1Id = inn.currentBowler;
  const lastBowler2Id = inn.currentBowler2;

  const bowlingSquadIds = currentMatch.bowlingSquad || [];
  const bowlingPlayers = bowlingSquadIds.map(id => DB.getPlayer(id)).filter(Boolean);
  const players = bowlingPlayers.length ? bowlingPlayers : DB.players;

  // Get keeper for bowling team
  const bowlingTeamName = inn.bowlingTeam;
  const keeperId = currentMatch.keepers?.[bowlingTeamName] || null;

  const teamLabel = document.querySelector('#newBowlerModal h2');
  if (teamLabel) teamLabel.textContent = `Select Bowler(s) — ${inn.bowlingTeam}`;

  const _buildBowlerCards = (pickerId, isLastCheck) => {
    const picker = document.getElementById(pickerId);
    if (!players.length) { picker.innerHTML = '<div class="squad-selector-empty">No players found.</div>'; return; }
    picker.innerHTML = players.map(p => {
      const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
      const isLastBowler = isLastCheck(p.id);
      const isKeeper = p.id === keeperId;
      const disabled = isLastBowler || isKeeper;
      let tag = '';
      if (isLastBowler) tag = '<div style="position:absolute;top:4px;left:4px;background:#e53e3e;color:#fff;font-size:9px;padding:2px 6px;border-radius:4px;font-weight:700;">LAST OVER</div>';
      else if (isKeeper) tag = '<div style="position:absolute;top:4px;left:4px;background:#805ad5;color:#fff;font-size:9px;padding:2px 6px;border-radius:4px;font-weight:700;">KEEPER</div>';
      return `<div class="squad-player-card${disabled ? ' disabled' : ''}" data-id="${p.id}" data-last="${isLastBowler}" data-keeper="${isKeeper}">
        <div class="squad-check-icon">✓</div>
        <div class="squad-player-avatar">${initials}</div>
        <div class="squad-player-name">${p.name}</div>
        <div class="squad-player-role">${p.role}</div>
        ${tag}
      </div>`;
    }).join('');
    picker.querySelectorAll('.squad-player-card').forEach(card => {
      card.addEventListener('click', () => {
        if (card.dataset.last === 'true') { showToast('This bowler bowled the last over'); return; }
        if (card.dataset.keeper === 'true') { showToast('Wicket-keeper cannot bowl'); return; }
        picker.querySelectorAll('.squad-player-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
      });
    });
  };

  if (inn.isTwelveBallOver) {
    document.getElementById('singleBowlerSelection').classList.add('hidden');
    document.getElementById('dualBowlerSelection').classList.remove('hidden');
    document.getElementById('newBowlerInstruction').textContent =
      'Over complete. Select 2 new bowlers. Previous bowlers cannot bowl consecutive overs.';
    _buildBowlerCards('newBowler1Picker', id => id === lastBowler1Id || id === lastBowler2Id);
    _buildBowlerCards('newBowler2Picker', id => id === lastBowler1Id || id === lastBowler2Id);
  } else {
    document.getElementById('singleBowlerSelection').classList.remove('hidden');
    document.getElementById('dualBowlerSelection').classList.add('hidden');
    document.getElementById('newBowlerInstruction').textContent =
      'Over complete. Select the next bowler from the bowling team\'s squad.';
    _buildBowlerCards('newBowlerPicker', id => id === lastBowler1Id);
  }

  openModal('newBowlerModal');
}

function confirmNewBowler() {
  const inn = getCurrentInnings();
  if (!inn) return;
  
  if (inn.isTwelveBallOver) {
    const bowler1 = document.querySelector('#newBowler1Picker .squad-player-card.selected');
    const bowler2 = document.querySelector('#newBowler2Picker .squad-player-card.selected');
    
    if (!bowler1 || !bowler2) { 
      showToast('Select both bowlers'); 
      return; 
    }
    
    if (bowler1.dataset.id === bowler2.dataset.id) {
      showToast('Select two different bowlers');
      return;
    }
    
    const bowler1Id = bowler1.dataset.id;
    const bowler2Id = bowler2.dataset.id;
    
    if (!inn.bowlers[bowler1Id]) inn.bowlers[bowler1Id] = createBowlerStats(bowler1Id);
    if (!inn.bowlers[bowler2Id]) inn.bowlers[bowler2Id] = createBowlerStats(bowler2Id);
    
    inn.currentBowler = bowler1Id;
    inn.currentBowler2 = bowler2Id;
    inn.activeBowlerInTwelveBall = 1;
    
    closeAllModals();
    syncMatch();
    updateScoreboard();
    
    const p1 = DB.getPlayer(bowler1Id);
    const p2 = DB.getPlayer(bowler2Id);
    showToast(`${p1?.name || 'Bowler 1'} & ${p2?.name || 'Bowler 2'} to bowl`);
  } else {
    const selected = document.querySelector('#newBowlerPicker .squad-player-card.selected');
    if (!selected) { showToast('Select a bowler'); return; }
    if (selected.dataset.last === 'true') { showToast('A bowler cannot bowl two consecutive overs'); return; }
    if (selected.dataset.keeper === 'true') { showToast('Wicket-keeper cannot bowl'); return; }
    const playerId = selected.dataset.id;
    if (!inn.bowlers[playerId]) inn.bowlers[playerId] = createBowlerStats(playerId);
    inn.currentBowler = playerId;
    closeAllModals();
    syncMatch();
    updateScoreboard();
    const p = DB.getPlayer(playerId);
    showToast(`${p?.name || 'Bowler'} to bowl`);
  }
}

function endInnings() {
  const inn = getCurrentInnings();
  if (!inn) return;

  // Super over innings — delegate to super over handler
  if (inn.isSuperOver) {
    syncMatch();
    updateScoreboard();
    _endSuperOverInnings();
    return;
  }

  if (currentMatch.currentInnings === 0) {
    const target = inn.runs + 1;
    // In 2nd innings: batting = inn1's bowling team, bowling = inn1's batting team
    const inn2BattingTeam = inn.bowlingTeam;
    const inn2BowlingTeam = inn.battingTeam;
    const inn2 = createInnings(inn2BattingTeam, inn2BowlingTeam, inn.overs);
    inn2.target = target;
    inn2.isTwelveBallOver = inn.isTwelveBallOver;
    currentMatch.innings[1] = inn2;
    currentMatch.currentInnings = 1;

    // Swap squads for 2nd innings
    const inn2BattingSquad = currentMatch.bowlingSquad || [];
    const inn2BowlingSquad = currentMatch.battingSquad || [];
    currentMatch.battingSquad = inn2BattingSquad;
    currentMatch.bowlingSquad = inn2BowlingSquad;
    syncMatch();

    // Show 1st innings scorecard first, then let user start 2nd innings
    _showInn1ScorecardBreak(inn, inn2BattingTeam, target, inn2BattingSquad, inn2BowlingSquad);
    return;
  } else {
    completeMatch();
  }
}

function _showInn1ScorecardBreak(inn1, inn2BattingTeam, target, inn2BattingSquad, inn2BowlingSquad) {
  // Build scorecard HTML for 1st innings
  const inn2 = currentMatch.innings[1];
  const inn2BowlingTeam = inn1.battingTeam;

  let html = `<div class="sc-inn1-break-header">
    <div class="sc-inn1-break-label">1st Innings Complete</div>
    <div class="sc-inn1-break-score">${inn1.battingTeam}: <span>${inn1.runs}/${inn1.wickets}</span></div>
    <div class="sc-inn1-break-overs">(${Math.floor(inn1.balls/6)}.${inn1.balls%6} overs)</div>
    <div class="sc-inn1-break-target">${inn2BattingTeam} need <strong>${target}</strong> to win</div>
  </div>`;

  // Batting table
  html += `<div class="sc-table-label" style="margin-top:16px">Batting</div>
  <div style="overflow-x:auto"><table class="scorecard-table">
    <thead><tr><th>Batter</th><th>Status</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>`;
  inn1.battingOrder.forEach(pid => {
    const b = inn1.batters[pid];
    if (!b) return;
    const p = DB.getPlayer(pid);
    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
    const isCaptain = currentMatch.captains && currentMatch.captains[inn1.battingTeam] === pid;
    html += `<tr>
      <td><strong>${p?.name || pid}${isCaptain ? ' <span style="color:#a78bfa;font-size:11px">(c)</span>' : ''}</strong></td>
      <td class="player-out">${b.dismissed ? b.dismissal : 'not out'}</td>
      <td><strong>${b.runs}</strong></td><td>${b.balls}</td>
      <td>${b.fours}</td><td>${b.sixes}</td><td>${sr}</td>
    </tr>`;
  });
  const extrasTotal = Object.values(inn1.extras).reduce((s,v) => s+v, 0);
  html += `<tr class="sc-extras-row">
    <td colspan="2">Extras (W:${inn1.extras.wide} NB:${inn1.extras.noBall} B:${inn1.extras.bye} LB:${inn1.extras.legBye})</td>
    <td><strong>${extrasTotal}</strong></td><td colspan="4"></td>
  </tr></tbody></table></div>`;

  // Bowling table
  html += `<div class="sc-table-label" style="margin-top:16px">Bowling</div>
  <div style="overflow-x:auto"><table class="scorecard-table">
    <thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>`;
  Object.values(inn1.bowlers).forEach(bwl => {
    const p = DB.getPlayer(bwl.playerId);
    const econ = bwl.balls > 0 ? (bwl.runs / (bwl.balls / 6)).toFixed(2) : '0.00';
    html += `<tr>
      <td><strong>${p?.name || bwl.playerId}</strong></td>
      <td>${bwl.overs}.${bwl.balls % 6}</td>
      <td>${bwl.maidens}</td><td>${bwl.runs}</td>
      <td><strong>${bwl.wickets}</strong></td><td>${econ}</td>
    </tr>`;
  });
  html += `</tbody></table></div>`;

  document.getElementById('inn1BreakBody').innerHTML = html;
  // Store context for when user clicks Start 2nd Innings
  window._inn2SetupContext = { inn1, inn2BattingTeam, inn2BowlingTeam, target, inn2BattingSquad, inn2BowlingSquad };
  openModal('inn1BreakModal');
}

function startSecondInningsSetup() {
  closeAllModals();
  const ctx = window._inn2SetupContext;
  if (!ctx) return;
  const { inn2BattingTeam, inn2BowlingTeam, target, inn2BattingSquad, inn2BowlingSquad } = ctx;
  const inn2 = currentMatch.innings[1];

  const inn2BatPlayers = inn2BattingSquad.map(id => DB.getPlayer(id)).filter(Boolean);
  const inn2BowlPlayers = inn2BowlingSquad.map(id => DB.getPlayer(id)).filter(Boolean);

  document.getElementById('secondInningsTarget').innerHTML =
    `<strong>${inn2BattingTeam}</strong> need <strong>${target}</strong> runs to win off ${ctx.inn1.overs} overs.`;
  document.getElementById('inn2BattingLabel').textContent = `${inn2BattingTeam} — Select Playing XI`;

  if (inn2.isTwelveBallOver) {
    document.getElementById('inn2BowlingLabel').textContent = `${inn2BowlingTeam} — Opening Bowlers`;
    document.getElementById('inn2SingleBowler').classList.add('hidden');
    document.getElementById('inn2DualBowler').classList.remove('hidden');
    ['inn2Bowler1Picker', 'inn2Bowler2Picker'].forEach(pickerId => {
      const picker = document.getElementById(pickerId);
      picker.innerHTML = inn2BowlPlayers.map(p => {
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
        });
      });
    });
  } else {
    document.getElementById('inn2BowlingLabel').textContent = `${inn2BowlingTeam} — Opening Bowler`;
    document.getElementById('inn2SingleBowler').classList.remove('hidden');
    document.getElementById('inn2DualBowler').classList.add('hidden');
    const picker = document.getElementById('inn2BowlerPicker');
    picker.innerHTML = inn2BowlPlayers.map(p => {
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
      });
    });
  }

  const batContainer = document.getElementById('inn2BattingSquad');
  batContainer.innerHTML = inn2BatPlayers.map(p => squadRowHTML(p)).join('') ||
    '<div class="squad-selector-empty">No players in squad.</div>';
  batContainer.querySelectorAll('.squad-player-card').forEach(card => {
    card.addEventListener('click', () => {
      card.classList.toggle('selected');
      document.getElementById('inn2SquadCount').textContent =
        batContainer.querySelectorAll('.squad-player-card.selected').length;
      _refreshInn2BattingPickers(inn2BatPlayers);
    });
  });

  const inn2SelectAllBtn = document.getElementById('inn2SelectAllBtn');
  if (inn2SelectAllBtn) {
    inn2SelectAllBtn.onclick = () => {
      const cards = batContainer.querySelectorAll('.squad-player-card');
      const allSelected = cards.length === batContainer.querySelectorAll('.squad-player-card.selected').length;
      cards.forEach(c => allSelected ? c.classList.remove('selected') : c.classList.add('selected'));
      document.getElementById('inn2SquadCount').textContent =
        batContainer.querySelectorAll('.squad-player-card.selected').length;
      inn2SelectAllBtn.textContent = allSelected ? 'Select All' : 'Deselect All';
      _refreshInn2BattingPickers(inn2BatPlayers);
    };
    inn2SelectAllBtn.textContent = 'Select All';
  }

  ['inn2Opener1Picker','inn2Opener2Picker'].forEach(id => {
    document.getElementById(id).innerHTML = '<div class="picker-placeholder">Select squad first</div>';
  });

  openModal('secondInningsModal');
}

function _refreshInn2BattingPickers(allPlayers) {
  const selectedIds = new Set([...document.querySelectorAll('#inn2BattingSquad .squad-player-card.selected')].map(r => r.dataset.id));
  const players = allPlayers.filter(p => selectedIds.has(p.id));
  ['inn2Opener1Picker','inn2Opener2Picker'].forEach(pickerId => {
    const cur = document.querySelector(`#${pickerId} .squad-player-card.selected`)?.dataset?.id || null;
    _buildPickerFromPlayers(pickerId, players, cur);
  });
}

function confirmSecondInnings() {
  const inn2 = getCurrentInnings();
  if (!inn2) return;

  const o1id  = document.querySelector('#inn2Opener1Picker .squad-player-card.selected')?.dataset?.id;
  const o2id  = document.querySelector('#inn2Opener2Picker .squad-player-card.selected')?.dataset?.id;

  if (!o1id || !o2id) { showToast('Select both opening batters'); return; }
  if (o1id === o2id)  { showToast('Openers must be different players'); return; }

  // Build batting order from selected playing XI
  const playingXI = [...document.querySelectorAll('#inn2BattingSquad .squad-player-card.selected')].map(r => r.dataset.id);

  inn2.batters[o1id] = createBatterStats(o1id);
  inn2.batters[o2id] = createBatterStats(o2id);
  inn2.battingOrder = [o1id, o2id, ...playingXI.filter(id => id !== o1id && id !== o2id)];
  inn2.nextBatterIndex = 2;
  inn2.currentBatter1 = o1id;
  inn2.currentBatter2 = o2id;
  inn2.onStrike = o1id;
  inn2.maxWickets = Math.max(inn2.battingOrder.length - 1, 1);
  
  // Handle bowling based on 12-ball over mode
  if (inn2.isTwelveBallOver) {
    const bwl1id = document.querySelector('#inn2Bowler1Picker .squad-player-card.selected')?.dataset?.id;
    const bwl2id = document.querySelector('#inn2Bowler2Picker .squad-player-card.selected')?.dataset?.id;
    
    if (!bwl1id || !bwl2id) { showToast('Select both bowlers'); return; }
    if (bwl1id === bwl2id) { showToast('Bowlers must be different players'); return; }
    
    inn2.bowlers[bwl1id] = createBowlerStats(bwl1id);
    inn2.bowlers[bwl2id] = createBowlerStats(bwl2id);
    inn2.currentBowler = bwl1id;
    inn2.currentBowler2 = bwl2id;
    inn2.activeBowlerInTwelveBall = 1;
  } else {
    const bwlid = document.querySelector('#inn2BowlerPicker .squad-player-card.selected')?.dataset?.id;
    if (!bwlid) { showToast('Select the opening bowler'); return; }
    inn2.bowlers[bwlid] = createBowlerStats(bwlid);
    inn2.currentBowler = bwlid;
  }

  closeAllModals();
  syncMatch();
  updateScoreboard();
  showToast(`2nd Innings started. Target: ${inn2.target}`);
}

function completeMatch() {
  const inn1 = currentMatch.innings[0];
  const inn2 = currentMatch.innings[1];
  currentMatch.status = 'completed';

  if (inn2) {
    if (inn2.runs >= inn2.target) {
      const wktsLeft = (inn2.maxWickets ?? Math.max((inn2.battingOrder?.length || 11) - 1, 1)) - inn2.wickets;
      currentMatch.result = `${inn2.battingTeam} won by ${wktsLeft} wicket${wktsLeft !== 1 ? 's' : ''}`;
    } else if (inn2.wickets >= (inn2.maxWickets ?? Math.max((inn2.battingOrder?.length || 11) - 1, 1)) || inn2.balls >= inn2.overs * 6) {
      const diff = inn1.runs - inn2.runs;
      if (diff > 0) {
        currentMatch.result = `${inn1.battingTeam} won by ${diff} run${diff !== 1 ? 's' : ''}`;
      } else {
        // TIED — ask for super over
        currentMatch.result = 'Match tied';
        syncMatch();
        _promptSuperOverDecision(inn1, inn2);
        return;
      }
    }
  } else {
    currentMatch.result = `${inn1.battingTeam} innings complete`;
  }

  _finaliseMatch();
}

function _finaliseMatch() {
  DB.activeMatch = null;
  DB.updateMatch(currentMatch);
  DB.save();

  const completedMatchId = currentMatch.id;
  showToast(currentMatch.result || 'Match completed');
  showMatchSummary(currentMatch);
  updateDashboard();
  renderMatchesList();
  currentMatch = null;
  document.getElementById('scoringActive').classList.add('hidden');
  document.getElementById('scoringIdle').classList.remove('hidden');

  if (typeof onMatchCompleted === 'function') onMatchCompleted(completedMatchId);
}

// ===== SUPER OVER =====
// Track which super over number we're on (for display)
let _superOverCount = 0;

function _promptSuperOverDecision(inn1, inn2) {
  const info = document.getElementById('superOverDecisionInfo');
  info.textContent = `${inn1.battingTeam} ${inn1.runs}/${inn1.wickets}  vs  ${inn2.battingTeam} ${inn2.runs}/${inn2.wickets} — Scores are level!`;
  openModal('superOverDecisionModal');
}

function settleAsTied() {
  closeAllModals();
  _finaliseMatch();
}

function startSuperOver() {
  closeAllModals();
  _superOverCount++;

  // In super over: team that batted 2nd in the main match bats first
  const lastInn = currentMatch.innings[currentMatch.innings.length - 1];
  const soTeam1 = lastInn.battingTeam;
  const soTeam2 = lastInn.bowlingTeam;

  const soTeam1Squad = currentMatch.battingSquad || [];
  const soTeam2Squad = currentMatch.bowlingSquad || [];

  // Collect players used in previous super overs
  const usedByTeam = _getSuperOverUsedPlayers();

  const soInn1 = createInnings(soTeam1, soTeam2, 1);
  soInn1.isSuperOver = true;
  soInn1.superOverNum = _superOverCount;
  soInn1.maxWickets = 2;

  const soInn2 = createInnings(soTeam2, soTeam1, 1);
  soInn2.isSuperOver = true;
  soInn2.superOverNum = _superOverCount;
  soInn2.maxWickets = 2;

  currentMatch.innings.push(soInn1);
  currentMatch.innings.push(null);
  currentMatch.currentInnings = currentMatch.innings.length - 2;

  currentMatch.battingSquad = soTeam1Squad;
  currentMatch.bowlingSquad = soTeam2Squad;

  syncMatch();
  _openSuperOverSetup(soTeam1, soTeam2, soTeam1Squad, soTeam2Squad, usedByTeam);
}

// Returns { teamName: Set<playerId> } of players used in previous super overs
function _getSuperOverUsedPlayers() {
  const used = {};
  currentMatch.innings.forEach(inn => {
    if (!inn || !inn.isSuperOver) return;
    const team = inn.battingTeam;
    if (!used[team]) used[team] = new Set();
    // Batters who played
    Object.keys(inn.batters).forEach(id => used[team].add(id));
    // Bowlers who bowled
    Object.keys(inn.bowlers).forEach(id => {
      const bowlingTeam = inn.bowlingTeam;
      if (!used[bowlingTeam]) used[bowlingTeam] = new Set();
      used[bowlingTeam].add(id);
    });
  });
  return used;
}

function _openSuperOverSetup(battingTeam, bowlingTeam, battingSquadIds, bowlingSquadIds, usedByTeam) {
  const soNum = _superOverCount > 1 ? ` #${_superOverCount}` : '';
  document.getElementById('superOverSetupTitle').textContent = `⚡ Super Over${soNum} Setup`;
  document.getElementById('superOverSetupInfo').innerHTML =
    `<strong>${battingTeam}</strong> will bat. <strong>${bowlingTeam}</strong> will bowl.<br>
     <span style="color:#667eea;font-size:12px">1 over · Max 2 wickets · New players only</span>`;
  document.getElementById('soBowlerLabel').textContent = `${bowlingTeam} — Bowler`;

  const usedBat = usedByTeam?.[battingTeam] || new Set();
  const usedBowl = usedByTeam?.[bowlingTeam] || new Set();

  // For the current SO innings: find who batted/bowled in the CURRENT SO (not previous)
  // so we can enforce: batters can't bowl, bowlers can't bat
  const currentSOBatters = new Set();
  const currentSOBowlers = new Set();
  currentMatch.innings.forEach(inn => {
    if (!inn || !inn.isSuperOver || inn.superOverNum !== _superOverCount) return;
    if (inn.battingTeam === battingTeam) Object.keys(inn.batters).forEach(id => currentSOBatters.add(id));
    if (inn.bowlingTeam === battingTeam) Object.keys(inn.bowlers).forEach(id => currentSOBowlers.add(id));
    if (inn.battingTeam === bowlingTeam) Object.keys(inn.batters).forEach(id => currentSOBowlers.add(id));
    if (inn.bowlingTeam === bowlingTeam) Object.keys(inn.bowlers).forEach(id => currentSOBatters.add(id));
  });

  // Batting team: exclude used in prev SOs + those who bowled in current SO
  const batPlayers = battingSquadIds.map(id => DB.getPlayer(id)).filter(Boolean).map(p => ({
    ...p,
    _disabled: usedBat.has(p.id) || currentSOBowlers.has(p.id),
    _disabledReason: usedBat.has(p.id) ? 'Used in previous SO' : currentSOBowlers.has(p.id) ? 'Bowled this SO' : null
  }));

  // Bowling team: exclude used in prev SOs + those who batted in current SO
  const bowlPlayers = bowlingSquadIds.map(id => DB.getPlayer(id)).filter(Boolean).map(p => ({
    ...p,
    _disabled: usedBowl.has(p.id) || currentSOBatters.has(p.id),
    _disabledReason: usedBowl.has(p.id) ? 'Used in previous SO' : currentSOBatters.has(p.id) ? 'Batted this SO' : null
  }));

  _buildSOPicker('soOpener1Picker', batPlayers);
  _buildSOPicker('soOpener2Picker', batPlayers);
  _buildSOPicker('soOpener3Picker', batPlayers);
  _buildSOPicker('soBowlerPicker', bowlPlayers);

  openModal('superOverSetupModal');
}

// Card picker with disabled state and reason tooltip for super over
function _buildSOPicker(pickerId, players) {
  const picker = document.getElementById(pickerId);
  if (!players.length) { picker.innerHTML = '<div class="squad-selector-empty">No eligible players.</div>'; return; }
  picker.classList.add('squad-selector');
  picker.innerHTML = players.map(p => {
    const initials = p.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
    const disabled = p._disabled;
    return `<div class="squad-player-card${disabled ? ' disabled' : ''}" data-id="${p.id}" data-disabled="${disabled}">
      <div class="squad-check-icon">✓</div>
      <div class="squad-player-avatar">${initials}</div>
      <div class="squad-player-name">${p.name}</div>
      <div class="squad-player-role">${disabled ? `<span style="color:#e53e3e;font-size:10px">${p._disabledReason}</span>` : p.role}</div>
    </div>`;
  }).join('');
  picker.querySelectorAll('.squad-player-card').forEach(card => {
    card.addEventListener('click', () => {
      if (card.dataset.disabled === 'true') {
        const reason = players.find(p => p.id === card.dataset.id)?._disabledReason || 'Not eligible';
        showToast(`❌ ${reason} — cannot play`);
        return;
      }
      picker.querySelectorAll('.squad-player-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
    });
  });
}

function confirmSuperOver() {
  const inn = getCurrentInnings();
  if (!inn) return;

  const o1id = document.querySelector('#soOpener1Picker .squad-player-card.selected')?.dataset?.id;
  const o2id = document.querySelector('#soOpener2Picker .squad-player-card.selected')?.dataset?.id;
  const o3id = document.querySelector('#soOpener3Picker .squad-player-card.selected')?.dataset?.id;
  const bwlid = document.querySelector('#soBowlerPicker .squad-player-card.selected')?.dataset?.id;

  if (!o1id || !o2id) { showToast('Select both opening batters'); return; }
  if (o1id === o2id) { showToast('Openers must be different players'); return; }
  if (!o3id) { showToast('Select the 3rd batter (reserve)'); return; }
  if ([o1id, o2id].includes(o3id)) { showToast('3rd batter must be different from openers'); return; }
  if (!bwlid) { showToast('Select the bowler'); return; }

  inn.batters[o1id] = createBatterStats(o1id);
  inn.batters[o2id] = createBatterStats(o2id);
  // 3 players in batting order — allows 2 wickets
  inn.battingOrder = [o1id, o2id, o3id];
  inn.nextBatterIndex = 2;
  inn.currentBatter1 = o1id;
  inn.currentBatter2 = o2id;
  inn.onStrike = o1id;
  inn.maxWickets = 2;
  inn.bowlers[bwlid] = createBowlerStats(bwlid);
  inn.currentBowler = bwlid;

  closeAllModals();
  syncMatch();
  updateScoreboard();
  showToast(`Super Over started! ${inn.battingTeam} batting`);
}

function _endSuperOverInnings() {
  const innIdx = currentMatch.currentInnings;
  const soInn1 = currentMatch.innings[innIdx];

  if (!soInn1.soSecond) {
    // Set up SO innings 2
    const soInn2 = currentMatch.innings[innIdx + 1] || createInnings(soInn1.bowlingTeam, soInn1.battingTeam, 1);
    soInn2.isSuperOver = true;
    soInn2.superOverNum = _superOverCount;
    soInn2.maxWickets = 2;
    soInn2.soSecond = true;
    soInn2.target = soInn1.runs + 1;
    currentMatch.innings[innIdx + 1] = soInn2;
    currentMatch.currentInnings = innIdx + 1;

    // Swap squads
    const tmp = currentMatch.battingSquad;
    currentMatch.battingSquad = currentMatch.bowlingSquad;
    currentMatch.bowlingSquad = tmp;

    syncMatch();

    // Use _openSuperOverSetup so all restrictions (keeper, prev SO players, bat/bowl swap) apply
    const usedByTeam = _getSuperOverUsedPlayers();
    // Override title/info for 2nd innings context
    _openSuperOverSetup(soInn2.battingTeam, soInn2.bowlingTeam,
      currentMatch.battingSquad, currentMatch.bowlingSquad, usedByTeam);

    // Update info text to show target
    document.getElementById('superOverSetupInfo').innerHTML =
      `<strong>${soInn2.battingTeam}</strong> need <strong>${soInn2.target}</strong> to win.<br>
       <span style="color:#667eea;font-size:12px">1 over · Max 2 wickets · New players only</span>`;
    document.getElementById('superOverSetupTitle').textContent =
      `⚡ Super Over${_superOverCount > 1 ? ' #' + _superOverCount : ''} — 2nd Innings`;
  } else {
    _resolveSuperOver(soInn1, currentMatch.innings[innIdx]);
  }
}

function _resolveSuperOver(soInn1Ref, soInn2) {
  // soInn1 is the one before soInn2 in innings array
  const soInn1 = currentMatch.innings[currentMatch.currentInnings - 1];

  if (soInn2.runs >= soInn2.target) {
    const wktsLeft = 2 - soInn2.wickets;
    currentMatch.result = `${soInn2.battingTeam} won Super Over by ${wktsLeft} wicket${wktsLeft !== 1 ? 's' : ''}`;
    _finaliseMatch();
  } else if (soInn2.wickets >= 2 || soInn2.balls >= 6) {
    const diff = soInn1.runs - soInn2.runs;
    if (diff > 0) {
      currentMatch.result = `${soInn1.battingTeam} won Super Over by ${diff} run${diff !== 1 ? 's' : ''}`;
      _finaliseMatch();
    } else {
      // Another tie — prompt again
      currentMatch.result = 'Super Over tied';
      syncMatch();
      const info = document.getElementById('superOverDecisionInfo');
      const soNum = _superOverCount > 1 ? ` #${_superOverCount}` : '';
      info.innerHTML = `Super Over${soNum} also tied! ${soInn1.battingTeam} ${soInn1.runs}/${soInn1.wickets} vs ${soInn2.battingTeam} ${soInn2.runs}/${soInn2.wickets}`;
      openModal('superOverDecisionModal');
    }
  }
}

function syncMatch() {
  if (!currentMatch) return;
  DB.updateMatch(currentMatch);
  DB.activeMatch = currentMatch;
  DB.save();
}

function addCommentary(inn, runs, batterId, bowlerId, note) {
  const batter = DB.getPlayer(batterId);
  const bowler = DB.getPlayer(bowlerId);
  const overNum = inn.overHistory.length;
  const ballNum = inn.currentOver.length;
  const text = note
    ? `${overNum}.${ballNum} ${bowler?.name || 'Bowler'} to ${batter?.name || 'Batter'} — ${note}`
    : `${overNum}.${ballNum} ${bowler?.name || 'Bowler'} to ${batter?.name || 'Batter'} — ${runs === 0 ? 'Dot ball' : runs + ' run' + (runs !== 1 ? 's' : '')}`;
  inn.commentary.unshift({ text, runs, note });
  if (inn.commentary.length > 50) inn.commentary.pop();
}

function showScoringUI() {
  document.getElementById('scoringIdle').classList.add('hidden');
  document.getElementById('scoringActive').classList.remove('hidden');
}

// ===== SCOREBOARD UI =====
function updateScoreboard() {
  const inn = getCurrentInnings();
  if (!inn || !currentMatch) return;

  const overs = Math.floor(inn.balls / 6);
  const balls = inn.balls % 6;
  const rr = inn.balls > 0 ? ((inn.runs / inn.balls) * 6).toFixed(2) : '0.00';

  document.getElementById('matchTitle').textContent = currentMatch.title;
  document.getElementById('inningsBadge').textContent = currentMatch.currentInnings === 0 ? '1st Innings' : '2nd Innings';
  document.getElementById('liveRuns').textContent = inn.runs;
  document.getElementById('liveWickets').textContent = inn.wickets;
  document.getElementById('liveOvers').textContent = `${overs}.${balls} overs`;
  document.getElementById('liveRR').textContent = `RR: ${rr}`;

  const targetEl = document.getElementById('liveTarget');
  if (inn.target) {
    targetEl.textContent = `Need ${inn.target - inn.runs} off ${inn.overs * 6 - inn.balls} balls`;
    targetEl.classList.remove('hidden');
  } else {
    targetEl.classList.add('hidden');
  }

  // Hero card (only update if elements exist — dashboard may be redesigned)
  const heroScoreEl = document.getElementById('heroScore');
  const heroDetailEl = document.getElementById('heroDetail');
  const heroMetaEl = document.getElementById('heroMeta');
  if (heroScoreEl) heroScoreEl.textContent = `${inn.runs}/${inn.wickets}`;
  if (heroDetailEl) heroDetailEl.textContent = `${currentMatch.title} · ${overs}.${balls} ov`;
  if (heroMetaEl) heroMetaEl.textContent = inn.target
    ? `Target: ${inn.target} · Need ${inn.target - inn.runs} off ${inn.overs * 6 - inn.balls} balls`
    : `RR: ${rr}`;

  // Batters
  const b1 = inn.batters[inn.currentBatter1];
  const b2 = inn.batters[inn.currentBatter2];
  const p1 = DB.getPlayer(inn.currentBatter1);
  const p2 = DB.getPlayer(inn.currentBatter2);

  if (b1 && p1) {
    document.getElementById('batter1Name').textContent = p1.name;
    document.getElementById('batter1Runs').textContent = b1.runs;
    document.getElementById('batter1Balls').textContent = `(${b1.balls})`;
    document.getElementById('batter1SR').textContent = `SR: ${b1.balls > 0 ? ((b1.runs / b1.balls) * 100).toFixed(0) : 0}`;
    document.getElementById('batter1Strike').style.display = inn.onStrike === inn.currentBatter1 ? 'inline' : 'none';
  }
  if (b2 && p2) {
    document.getElementById('batter2Name').textContent = p2.name;
    document.getElementById('batter2Runs').textContent = b2.runs;
    document.getElementById('batter2Balls').textContent = `(${b2.balls})`;
    document.getElementById('batter2SR').textContent = `SR: ${b2.balls > 0 ? ((b2.runs / b2.balls) * 100).toFixed(0) : 0}`;
    document.getElementById('batter2Strike').style.display = inn.onStrike === inn.currentBatter2 ? 'inline' : 'none';
  }

  // Bowler(s)
  const bwl = inn.bowlers[inn.currentBowler];
  const bwlP = DB.getPlayer(inn.currentBowler);
  if (bwl && bwlP) {
    document.getElementById('bowlerName').textContent = bwlP.name;
    document.getElementById('bowlerFigures').textContent = `${bwl.wickets}-${bwl.runs} (${bwl.overs}.${bwl.balls % 6})`;
  }
  
  // Second bowler for 12-ball overs
  const bowler2Info = document.getElementById('bowler2Info');
  if (inn.isTwelveBallOver && inn.currentBowler2) {
    const bwl2 = inn.bowlers[inn.currentBowler2];
    const bwl2P = DB.getPlayer(inn.currentBowler2);
    if (bwl2 && bwl2P) {
      document.getElementById('bowler2Name').textContent = bwl2P.name;
      document.getElementById('bowler2Figures').textContent = `${bwl2.wickets}-${bwl2.runs} (${bwl2.overs}.${bwl2.balls % 6})`;
      bowler2Info.classList.remove('hidden');
    }
    // Compute who bowls the NEXT delivery from current over ball count
    // Ball 0 (next is ball 1) → bowler1, ball 1 (next is ball 2) → bowler2, etc.
    const legalSoFar = inn.currentOver.filter(b => !['Wd', 'NB'].includes(b.label)).length;
    const nextIsB2 = legalSoFar % 2 === 1; // odd balls bowled → next is even → bowler2
    document.getElementById('bowler1ActiveDot').style.display = nextIsB2 ? 'none' : 'inline';
    document.getElementById('bowler2ActiveDot').style.display = nextIsB2 ? 'inline' : 'none';
  } else {
    bowler2Info.classList.add('hidden');
  }

  // Current over balls
  const overDisplay = document.getElementById('overDisplay');
  overDisplay.innerHTML = inn.currentOver.map(b =>
    `<div class="ball-dot ${b.class}">${b.label}</div>`
  ).join('');

  updateScorecardTabs(inn);
  updateQuickStats();
}

function updateScorecardTabs(inn) {
  // Batting tab
  const battingTab = document.getElementById('tabBatting');
  let battingHTML = '<table class="scorecard-table"><thead><tr><th>Batter</th><th>Dismissal</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>';
  inn.battingOrder.forEach(pid => {
    const b = inn.batters[pid];
    if (!b) return;
    const p = DB.getPlayer(pid);
    const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
    const isOnStrike = pid === inn.onStrike;
    battingHTML += `<tr class="${isOnStrike ? 'highlight-row' : ''}">
      <td>${p?.name || pid}${isOnStrike ? ' *' : ''}</td>
      <td class="player-out">${b.dismissed ? b.dismissal : (inn.battingOrder.indexOf(pid) < 2 ? 'batting' : 'yet to bat')}</td>
      <td>${b.runs}</td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td>${sr}</td>
    </tr>`;
  });
  battingHTML += `</tbody><tfoot><tr><td colspan="2"><strong>Extras</strong></td><td colspan="5">${Object.values(inn.extras).reduce((a,b)=>a+b,0)} (W:${inn.extras.wide} NB:${inn.extras.noBall} B:${inn.extras.bye} LB:${inn.extras.legBye})</td></tr></tfoot></table>`;
  battingTab.innerHTML = battingHTML;

  // Bowling tab
  const bowlingTab = document.getElementById('tabBowling');
  let bowlingHTML = '<table class="scorecard-table"><thead><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th></tr></thead><tbody>';
  Object.values(inn.bowlers).forEach(bwl => {
    const p = DB.getPlayer(bwl.playerId);
    const totalOvers = bwl.overs + (bwl.balls % 6) / 10;
    const econ = bwl.overs > 0 ? (bwl.runs / (bwl.balls / 6)).toFixed(2) : '0.00';
    bowlingHTML += `<tr>
      <td>${p?.name || bwl.playerId}</td>
      <td>${bwl.overs}.${bwl.balls % 6}</td>
      <td>${bwl.maidens}</td><td>${bwl.runs}</td><td>${bwl.wickets}</td><td>${econ}</td>
    </tr>`;
  });
  bowlingHTML += '</tbody></table>';
  bowlingTab.innerHTML = bowlingHTML;

  // Commentary tab
  const commTab = document.getElementById('tabCommentary');
  if (!inn.commentary.length) {
    commTab.innerHTML = '<div class="empty-state">No commentary yet.</div>';
    return;
  }
  commTab.innerHTML = '<div class="commentary-list">' + inn.commentary.map(c => {
    const cls = c.note?.includes('WICKET') ? 'wicket' : c.runs === 4 ? 'four' : c.runs === 6 ? 'six' : '';
    const label = c.note?.includes('WICKET') ? (c.runs > 0 ? `W+${c.runs}` : 'W') : c.runs === 0 ? '•' : String(c.runs);
    return `<div class="commentary-item">
      <div class="ball-dot ${cls}">${label}</div>
      <div class="commentary-text">${c.text}</div>
    </div>`;
  }).join('') + '</div>';
}

function switchTab(tab, btn) {
  document.querySelectorAll('.scorecard-tabs .tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  ['tabBatting', 'tabBowling', 'tabCommentary'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
  document.getElementById('tab' + tab.charAt(0).toUpperCase() + tab.slice(1)).classList.remove('hidden');
}
