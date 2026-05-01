// ===== DATA STORE =====
const DB = {
  players: [],
  teams: [],
  matches: [],
  tournaments: [],
  activeMatch: null,
  accounts: [],
  invites: [],
  currentAccount: null,

  save() {
    localStorage.setItem('cricdive_players', JSON.stringify(this.players));
    localStorage.setItem('cricdive_teams', JSON.stringify(this.teams));
    localStorage.setItem('cricdive_matches', JSON.stringify(this.matches));
    localStorage.setItem('cricdive_tournaments', JSON.stringify(this.tournaments));
    localStorage.setItem('cricdive_activeMatch', JSON.stringify(this.activeMatch));
    localStorage.setItem('cricdive_accounts', JSON.stringify(this.accounts));
    localStorage.setItem('cricdive_invites', JSON.stringify(this.invites));
    localStorage.setItem('cricdive_currentAccount', JSON.stringify(this.currentAccount));

    // Save to Firestore if user is logged in
    const user = firebase.auth().currentUser;
    if (user) {
      this.saveToFirestore(user.uid);
    }
  },

  load() {
    try {
      this.players = JSON.parse(localStorage.getItem('cricdive_players')) || [];
      this.teams = JSON.parse(localStorage.getItem('cricdive_teams')) || [];
      this.matches = JSON.parse(localStorage.getItem('cricdive_matches')) || [];
      this.tournaments = JSON.parse(localStorage.getItem('cricdive_tournaments')) || [];
      this.activeMatch = JSON.parse(localStorage.getItem('cricdive_activeMatch')) || null;
      this.accounts = JSON.parse(localStorage.getItem('cricdive_accounts')) || [];
      this.invites = JSON.parse(localStorage.getItem('cricdive_invites')) || [];
      this.currentAccount = JSON.parse(localStorage.getItem('cricdive_currentAccount')) || null;
    } catch(e) {
      this.players = []; this.teams = []; this.matches = []; this.tournaments = [];
      this.activeMatch = null; this.accounts = []; this.invites = []; this.currentAccount = null;
    }
  },

  async loadFromFirestore(uid) {
    try {
      if (!window.db) {
        console.warn('Firestore not initialized yet');
        return;
      }
      const doc = await window.db.collection('users').doc(uid).get();
      if (doc.exists) {
        const data = doc.data();
        this.players = data.players || [];
        this.teams = data.teams || [];
        this.matches = data.matches || [];
        this.tournaments = data.tournaments || [];
        this.activeMatch = data.activeMatch || null;
        this.invites = data.invites || [];
        this.save(); // cache locally
      }
    } catch (e) {
      console.error('Error loading from Firestore:', e);
    }
  },

  async saveToFirestore(uid) {
    try {
      if (!window.db) {
        console.warn('Firestore not initialized yet');
        return;
      }
      await window.db.collection('users').doc(uid).set({
        players: this.players,
        teams: this.teams,
        matches: this.matches,
        tournaments: this.tournaments,
        activeMatch: this.activeMatch,
        invites: this.invites,
        lastUpdated: new Date()
      });
    } catch (e) {
      console.error('Error saving to Firestore:', e);
    }
  },

  addPlayer(player) {
    player.id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2,6);
    this.players.push(player);
    this.save();
    return player;
  },

  addTeam(team) {
    team.id = 't_' + Date.now();
    // Track creator
    if (this.currentAccount) team.createdBy = this.currentAccount.id;
    this.teams.push(team);
    this.save();
    return team;
  },

  // Returns teams the current account created or is a member of
  getMyTeams() {
    if (!this.currentAccount) return this.teams;
    const accId = this.currentAccount.id;
    const mobile = this.currentAccount.mobile;
    // Find player linked to this account
    const myPlayer = this.players.find(p => p.mobile === mobile);
    return this.teams.filter(t =>
      t.createdBy === accId ||
      (myPlayer && t.players.includes(myPlayer.id))
    );
  },

  addMatch(match) {
    match.id = 'm_' + Date.now();
    this.matches.push(match);
    this.save();
    return match;
  },

  addAccount(account) {
    account.id = 'a_' + Date.now();
    account.createdAt = new Date().toISOString();
    this.accounts.push(account);
    this.save();
    return account;
  },

  getAccountByMobile(mobile) {
    return this.accounts.find(a => a.mobile === mobile.trim());
  },

  addInvite(invite) {
    invite.id = 'inv_' + Date.now();
    invite.createdAt = new Date().toISOString();
    invite.status = 'pending';
    this.invites.push(invite);
    this.save();
    return invite;
  },

  getInvitesForMobile(mobile) {
    return this.invites.filter(i => i.mobile === mobile.trim());
  },

  updateInvite(id, status) {
    const inv = this.invites.find(i => i.id === id);
    if (inv) { inv.status = status; this.save(); }
  },

  getPlayer(id) { return this.players.find(p => p.id === id); },
  getTeam(id) { return this.teams.find(t => t.id === id); },
  getMatch(id) { return this.matches.find(m => m.id === id); },

  deletePlayer(id) {
    this.players = this.players.filter(p => p.id !== id);
    // Remove from all teams
    this.teams.forEach(t => { t.players = t.players.filter(pid => pid !== id); });
    this.save();
  },

  deleteTeam(id) {
    this.teams = this.teams.filter(t => t.id !== id);
    this.save();
  },
  getTournament(id) { return this.tournaments.find(t => t.id === id); },

  updateMatch(match) {
    const idx = this.matches.findIndex(m => m.id === match.id);
    if (idx !== -1) this.matches[idx] = match;
    this.save();
  },

  addTournament(t) {
    t.id = 'trn_' + Date.now();
    t.createdAt = new Date().toISOString();
    this.tournaments.push(t);
    this.save();
    return t;
  },

  updateTournament(t) {
    const idx = this.tournaments.findIndex(x => x.id === t.id);
    if (idx !== -1) this.tournaments[idx] = t;
    this.save();
  },

  // Auto-save a team by name if it doesn't exist yet (used when typing team name in match setup)
  ensureTeamByName(name, playerIds = []) {
    if (!name) return null;
    const existing = this.teams.find(t => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      // Update players if new ones were selected
      if (playerIds.length > 0) {
        const merged = [...new Set([...existing.players, ...playerIds])];
        existing.players = merged;
      }
      // Claim ownership if not already set
      if (!existing.createdBy && this.currentAccount) {
        existing.createdBy = this.currentAccount.id;
      }
      this.save();
      return existing;
    }
    return this.addTeam({ name, players: playerIds });
  }
};

// ===== MATCH MODEL =====
function createMatch(config) {
  return {
    id: null,
    title: config.title,
    teamA: config.teamA,
    teamB: config.teamB,
    overs: config.overs,
    tossWonBy: config.tossWonBy,
    tossElected: config.tossElected,
    date: new Date().toISOString(),
    status: 'live', // live | completed
    result: '',
    innings: [
      createInnings(config.battingTeam, config.bowlingTeam, config.overs),
      null
    ],
    currentInnings: 0
  };
}

function createInnings(battingTeam, bowlingTeam, overs) {
  return {
    battingTeam,
    bowlingTeam,
    overs,
    runs: 0,
    wickets: 0,
    balls: 0, // legal deliveries
    extras: { wide: 0, noBall: 0, bye: 0, legBye: 0 },
    batters: {},   // playerId -> batter stats
    bowlers: {},   // playerId -> bowler stats
    partnerships: [],
    overHistory: [], // array of over arrays
    currentOver: [],
    battingOrder: [], // ordered list of player ids
    currentBatter1: null,
    currentBatter2: null,
    onStrike: null,
    currentBowler: null,
    currentBowler2: null, // For 12-ball overs
    isTwelveBallOver: false,
    activeBowlerInTwelveBall: 1, // 1 or 2
    nextBatterIndex: 0,
    target: null,
    commentary: []
  };
}

function createBatterStats(playerId) {
  return { playerId, runs: 0, balls: 0, fours: 0, sixes: 0, dismissed: false, dismissal: '', dismissedBy: '', fielder: '' };
}

function createBowlerStats(playerId) {
  return { playerId, overs: 0, balls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0, maidens: 0 };
}
