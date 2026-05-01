// ===== STATS ENGINE =====
const Stats = {
  battingAverage(player) {
    const innings = this._getBattingInnings(player.id);
    if (!innings.length) return 0;
    const totalRuns = innings.reduce((s, i) => s + i.runs, 0);
    const dismissals = innings.filter(i => i.dismissed).length;
    return dismissals === 0 ? totalRuns : +(totalRuns / dismissals).toFixed(2);
  },

  strikeRate(player) {
    const innings = this._getBattingInnings(player.id);
    const totalRuns = innings.reduce((s, i) => s + i.runs, 0);
    const totalBalls = innings.reduce((s, i) => s + i.balls, 0);
    return totalBalls === 0 ? 0 : +((totalRuns / totalBalls) * 100).toFixed(2);
  },

  highScore(player) {
    const innings = this._getBattingInnings(player.id);
    if (!innings.length) return 0;
    return Math.max(...innings.map(i => i.runs));
  },

  totalRuns(player) {
    return this._getBattingInnings(player.id).reduce((s, i) => s + i.runs, 0);
  },

  totalInnings(player) {
    return this._getBattingInnings(player.id).length;
  },

  fifties(player) {
    return this._getBattingInnings(player.id).filter(i => i.runs >= 50 && i.runs < 100).length;
  },

  hundreds(player) {
    return this._getBattingInnings(player.id).filter(i => i.runs >= 100).length;
  },

  bowlingAverage(player) {
    const spells = this._getBowlingSpells(player.id);
    const runs = spells.reduce((s, sp) => s + sp.runs, 0);
    const wkts = spells.reduce((s, sp) => s + sp.wickets, 0);
    return wkts === 0 ? 0 : +(runs / wkts).toFixed(2);
  },

  economyRate(player) {
    const spells = this._getBowlingSpells(player.id);
    const runs = spells.reduce((s, sp) => s + sp.runs, 0);
    const overs = spells.reduce((s, sp) => s + sp.balls / 6, 0);
    return overs === 0 ? 0 : +(runs / overs).toFixed(2);
  },

  totalWickets(player) {
    return this._getBowlingSpells(player.id).reduce((s, sp) => s + sp.wickets, 0);
  },

  bestBowling(player) {
    const spells = this._getBowlingSpells(player.id);
    if (!spells.length) return '0/0';
    const best = spells.reduce((b, sp) => {
      if (sp.wickets > b.wickets || (sp.wickets === b.wickets && sp.runs < b.runs)) return sp;
      return b;
    }, spells[0]);
    return `${best.wickets}/${best.runs}`;
  },

  _getBattingInnings(playerId) {
    const innings = [];
    DB.matches.forEach(m => {
      m.innings.forEach(inn => {
        if (!inn) return;
        if (inn.batters[playerId]) innings.push(inn.batters[playerId]);
      });
    });
    return innings;
  },

  _getBowlingSpells(playerId) {
    const spells = [];
    DB.matches.forEach(m => {
      m.innings.forEach(inn => {
        if (!inn) return;
        if (inn.bowlers[playerId]) spells.push(inn.bowlers[playerId]);
      });
    });
    return spells;
  },

  getPlayerSummary(player) {
    return {
      batting: {
        innings: this.totalInnings(player),
        runs: this.totalRuns(player),
        average: this.battingAverage(player),
        strikeRate: this.strikeRate(player),
        highScore: this.highScore(player),
        fifties: this.fifties(player),
        hundreds: this.hundreds(player)
      },
      bowling: {
        wickets: this.totalWickets(player),
        average: this.bowlingAverage(player),
        economy: this.economyRate(player),
        best: this.bestBowling(player)
      }
    };
  },

  getTopBatsmen(n = 5) {
    return [...DB.players]
      .map(p => ({ player: p, runs: this.totalRuns(p) }))
      .filter(x => x.runs > 0)
      .sort((a, b) => b.runs - a.runs)
      .slice(0, n);
  },

  getTopBowlers(n = 5) {
    return [...DB.players]
      .map(p => ({ player: p, wickets: this.totalWickets(p) }))
      .filter(x => x.wickets > 0)
      .sort((a, b) => b.wickets - a.wickets)
      .slice(0, n);
  },

  globalTotals() {
    let runs = 0, wickets = 0;
    DB.matches.forEach(m => {
      m.innings.forEach(inn => {
        if (!inn) return;
        runs += inn.runs;
        wickets += inn.wickets;
      });
    });
    return { runs, wickets };
  },

  generateAISummary(player) {
    const s = this.getPlayerSummary(player);
    const b = s.batting;
    const bw = s.bowling;
    const lines = [];
    if (b.innings > 0) {
      if (b.average >= 40) lines.push(`${player.name} is in exceptional batting form with an average of ${b.average}.`);
      else if (b.average >= 25) lines.push(`${player.name} has been a consistent contributor with the bat, averaging ${b.average}.`);
      else lines.push(`${player.name} has had a challenging time with the bat, averaging ${b.average}.`);
      if (b.strikeRate >= 130) lines.push(`The strike rate of ${b.strikeRate} shows an aggressive approach.`);
      else if (b.strikeRate >= 100) lines.push(`A strike rate of ${b.strikeRate} reflects a balanced batting style.`);
      if (b.hundreds > 0) lines.push(`${b.hundreds} century${b.hundreds > 1 ? 'ies' : ''} highlight the ability to convert starts into big scores.`);
      if (b.fifties > 0) lines.push(`${b.fifties} half-centur${b.fifties > 1 ? 'ies' : 'y'} demonstrate consistency at the crease.`);
    }
    if (bw.wickets > 0) {
      if (bw.economy <= 6) lines.push(`With the ball, an economy of ${bw.economy} makes ${player.name} a valuable asset in any conditions.`);
      else lines.push(`The bowling economy of ${bw.economy} suggests room for improvement in line and length.`);
      lines.push(`Best figures of ${bw.best} show the ability to take crucial wickets.`);
    }
    if (!lines.length) lines.push(`${player.name} hasn't featured in any matches yet. Get them on the field!`);
    return lines.join(' ');
  }
};
