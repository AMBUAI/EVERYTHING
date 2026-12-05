export interface SportsMatchLogItem {
  id: string;
  kind: 'b13_sports_match';
  sport: string;
  teamA: string;
  teamB: string;
  scoreA: number;
  scoreB: number;
  periodLabel: string;
  dateYmd: string;
  notes: string;
  createdAt: number;
}

export function formatClockSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function parseTimeHmsToSec(str: string): number | null {
  const clean = str.trim();
  if (!clean) return null;
  if (/^\d+(?:\.\d+)?$/.test(clean)) return Number(clean);
  const parts = clean.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

// ============================================================================
// 1. TOURNAMENT BRACKETS (SINGLE ELIMINATION, 4–32 TEAMS)
// ============================================================================

export interface BracketMatch {
  id: string;
  roundIdx: number;
  matchIdx: number;
  teamA: string | null;
  teamB: string | null;
  scoreA: string;
  scoreB: string;
  winner: string | null;
  isBye?: boolean;
}

export function seedOrder(bracketSize: number): number[] {
  let seeds = [1, 2];
  while (seeds.length < bracketSize) {
    const nextSum = seeds.length * 2 + 1;
    const expanded: number[] = [];
    for (const s of seeds) {
      expanded.push(s, nextSum - s);
    }
    seeds = expanded;
  }
  return seeds;
}

export function generateSingleEliminationBracket(participants: string[]): {
  bracketSize: number;
  rounds: BracketMatch[][];
} {
  const clean = participants.map((p) => p.trim()).filter(Boolean).slice(0, 32);
  if (clean.length < 2) {
    return {bracketSize: 4, rounds: []};
  }
  let bracketSize = 4;
  while (bracketSize < clean.length && bracketSize < 32) {
    bracketSize *= 2;
  }
  const order = seedOrder(bracketSize);
  const padded = order.map((seed) => clean[seed - 1] ?? 'BYE');

  const roundCount = Math.log2(bracketSize);
  const rounds: BracketMatch[][] = [];

  for (let r = 0; r < roundCount; r++) {
    const matchesInRound = bracketSize / Math.pow(2, r + 1);
    const roundMatches: BracketMatch[] = [];
    for (let m = 0; m < matchesInRound; m++) {
      if (r === 0) {
        const teamA = padded[m * 2];
        const teamB = padded[m * 2 + 1];
        const isBye = teamA === 'BYE' || teamB === 'BYE';
        const winner = teamA === 'BYE' && teamB === 'BYE'
          ? null
          : teamA === 'BYE'
            ? teamB
            : teamB === 'BYE'
              ? teamA
              : null;
        roundMatches.push({
          id: `r${r}_m${m}`,
          roundIdx: r,
          matchIdx: m,
          teamA,
          teamB,
          scoreA: '',
          scoreB: '',
          winner,
          isBye,
        });
      } else {
        roundMatches.push({
          id: `r${r}_m${m}`,
          roundIdx: r,
          matchIdx: m,
          teamA: null,
          teamB: null,
          scoreA: '',
          scoreB: '',
          winner: null,
        });
      }
    }
    rounds.push(roundMatches);
  }

  return propagateBracketWinners(rounds);
}

export function propagateBracketWinners(rounds: BracketMatch[][]): {
  bracketSize: number;
  rounds: BracketMatch[][];
} {
  const copy = rounds.map((rnd) => rnd.map((m) => ({...m})));
  for (let r = 0; r < copy.length - 1; r++) {
    for (let m = 0; m < copy[r].length; m++) {
      const curr = copy[r][m];
      const next = copy[r + 1][Math.floor(m / 2)];
      if (!next) continue;
      if (m % 2 === 0) next.teamA = curr.winner;
      else next.teamB = curr.winner;
      if (next.winner && next.winner !== next.teamA && next.winner !== next.teamB) {
        next.winner = null;
      }
      if (!next.winner && next.teamA && next.teamB) {
        // Auto resolve if one side is BYE
        if (next.teamA === 'BYE' && next.teamB !== 'BYE') next.winner = next.teamB;
        else if (next.teamB === 'BYE' && next.teamA !== 'BYE') next.winner = next.teamA;
      }
    }
  }
  const bracketSize = copy[0] ? copy[0].length * 2 : 0;
  return {bracketSize, rounds: copy};
}

export function updateBracketMatchScore(
  rounds: BracketMatch[][],
  roundIdx: number,
  matchIdx: number,
  scoreA: string,
  scoreB: string,
  explicitWinner?: string | null
): BracketMatch[][] {
  const next = rounds.map((rnd) => rnd.map((m) => ({...m})));
  const target = next[roundIdx]?.[matchIdx];
  if (!target) return next;
  target.scoreA = scoreA;
  target.scoreB = scoreB;
  if (explicitWinner !== undefined) {
    target.winner = explicitWinner;
  } else {
    const a = Number(scoreA);
    const b = Number(scoreB);
    if (scoreA !== '' && scoreB !== '' && Number.isFinite(a) && Number.isFinite(b) && a !== b) {
      target.winner = a > b ? target.teamA : target.teamB;
    } else if (!target.isBye) {
      target.winner = null;
    }
  }
  return propagateBracketWinners(next).rounds;
}

// ============================================================================
// 2. BERGER ROUND-ROBIN & LEAGUE TABLE
// ============================================================================

export interface RoundRobinFixture {
  id: string;
  round: number;
  home: string;
  away: string;
  homeScore: string;
  awayScore: string;
}

export function generateRoundRobinFixtures(teams: string[], legs: 1 | 2 = 1): RoundRobinFixture[] {
  const clean = teams.map((t) => t.trim()).filter(Boolean);
  if (clean.length < 2) return [];
  const list = [...clean];
  if (list.length % 2 === 1) list.push('BYE');
  const n = list.length;
  const totalRounds = n - 1;
  const fixtures: RoundRobinFixture[] = [];
  const fixed = list[0];
  const rotating = list.slice(1);

  for (let leg = 0; leg < legs; leg++) {
    const rot = [...rotating];
    for (let r = 0; r < totalRounds; r++) {
      const roundNum = leg * totalRounds + r + 1;
      const roundTeams = [fixed, ...rot];
      for (let i = 0; i < n / 2; i++) {
        const t1 = roundTeams[i];
        const t2 = roundTeams[n - 1 - i];
        if (t1 === 'BYE' || t2 === 'BYE') continue;
        const flip = leg === 1 || (r % 2 === 1 && i === 0);
        const home = flip ? t2 : t1;
        const away = flip ? t1 : t2;
        fixtures.push({
          id: `rr_r${roundNum}_${i}`,
          round: roundNum,
          home,
          away,
          homeScore: '',
          awayScore: '',
        });
      }
      const last = rot.pop()!;
      rot.unshift(last);
    }
  }
  return fixtures;
}

export interface LeagueRowInput {
  team: string;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  bonus?: number;
  recentForm?: string;
}

export interface LeagueStandingRow extends LeagueRowInput {
  rank: number;
  played: number;
  gd: number;
  points: number;
}

export type LeagueTieBreaker = 'points_gd_gf' | 'points_gf_gd' | 'points_wins_gd';

export function computeLeagueStandings(
  rows: LeagueRowInput[],
  rules: {winPts: number; drawPts: number; lossPts: number; tieBreaker: LeagueTieBreaker} = {
    winPts: 3,
    drawPts: 1,
    lossPts: 0,
    tieBreaker: 'points_gd_gf',
  }
): LeagueStandingRow[] {
  const computed: LeagueStandingRow[] = rows
    .filter((r) => r.team.trim())
    .map((r) => {
      const played = r.wins + r.draws + r.losses;
      const gd = r.gf - r.ga;
      const points = r.wins * rules.winPts + r.draws * rules.drawPts + r.losses * rules.lossPts + (r.bonus ?? 0);
      return {...r, rank: 0, played, gd, points};
    });

  computed.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (rules.tieBreaker === 'points_gf_gd') {
      if (b.gf !== a.gf) return b.gf - a.gf;
      if (b.gd !== a.gd) return b.gd - a.gd;
    } else if (rules.tieBreaker === 'points_wins_gd') {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.gd !== a.gd) return b.gd - a.gd;
    } else {
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
    }
    return a.team.localeCompare(b.team);
  });

  return computed.map((row, idx) => ({...row, rank: idx + 1}));
}

export function computeRoundRobinStandings(
  teams: string[],
  fixtures: RoundRobinFixture[],
  winPts = 3,
  drawPts = 1,
  lossPts = 0
): LeagueStandingRow[] {
  const map: Record<string, LeagueRowInput & {formArr: string[]}> = {};
  for (const t of teams.map((x) => x.trim()).filter(Boolean)) {
    map[t] = {team: t, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, formArr: []};
  }
  for (const fx of fixtures) {
    if (fx.homeScore.trim() === '' || fx.awayScore.trim() === '') continue;
    const hs = Number(fx.homeScore);
    const as = Number(fx.awayScore);
    if (!Number.isFinite(hs) || !Number.isFinite(as)) continue;
    if (!map[fx.home]) map[fx.home] = {team: fx.home, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, formArr: []};
    if (!map[fx.away]) map[fx.away] = {team: fx.away, wins: 0, draws: 0, losses: 0, gf: 0, ga: 0, formArr: []};
    map[fx.home].gf += hs;
    map[fx.home].ga += as;
    map[fx.away].gf += as;
    map[fx.away].ga += hs;
    if (hs > as) {
      map[fx.home].wins += 1;
      map[fx.away].losses += 1;
      map[fx.home].formArr.push('W');
      map[fx.away].formArr.push('L');
    } else if (hs < as) {
      map[fx.away].wins += 1;
      map[fx.home].losses += 1;
      map[fx.away].formArr.push('W');
      map[fx.home].formArr.push('L');
    } else {
      map[fx.home].draws += 1;
      map[fx.away].draws += 1;
      map[fx.home].formArr.push('D');
      map[fx.away].formArr.push('D');
    }
  }
  return computeLeagueStandings(
    Object.values(map).map((m) => ({...m, recentForm: m.formArr.slice(-5).join('')})),
    {winPts, drawPts, lossPts, tieBreaker: 'points_gd_gf'}
  );
}

// ============================================================================
// 3. FIXTURE SCHEDULER & CONFLICT DETECTION
// ============================================================================

export interface ScheduledFixture {
  id: string;
  dateYmd: string;
  timeHm: string;
  durationMin: number;
  homeTeam: string;
  awayTeam: string;
  venue: string;
  notes: string;
}

export interface FixtureConflict {
  fixtureAId: string;
  fixtureBId: string;
  type: 'team' | 'venue';
  reason: string;
}

export function detectScheduleConflicts(fixtures: ScheduledFixture[]): FixtureConflict[] {
  const conflicts: FixtureConflict[] = [];
  const toMinutes = (hm: string) => {
    const [h, m] = hm.split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 0;
  };
  for (let i = 0; i < fixtures.length; i++) {
    const a = fixtures[i];
    const startA = toMinutes(a.timeHm);
    const endA = startA + Math.max(15, a.durationMin || 90);
    for (let j = i + 1; j < fixtures.length; j++) {
      const b = fixtures[j];
      if (a.dateYmd !== b.dateYmd) continue;
      const startB = toMinutes(b.timeHm);
      const endB = startB + Math.max(15, b.durationMin || 90);
      const overlaps = startA < endB && startB < endA;
      if (!overlaps) continue;

      if (a.venue.trim() && b.venue.trim() && a.venue.trim().toLowerCase() === b.venue.trim().toLowerCase()) {
        conflicts.push({
          fixtureAId: a.id,
          fixtureBId: b.id,
          type: 'venue',
          reason: `Venue "${a.venue}" double-booked on ${a.dateYmd} (${a.timeHm} & ${b.timeHm}).`,
        });
      }
      const teamsA = [a.homeTeam.trim().toLowerCase(), a.awayTeam.trim().toLowerCase()].filter(Boolean);
      const teamsB = [b.homeTeam.trim().toLowerCase(), b.awayTeam.trim().toLowerCase()].filter(Boolean);
      const sharedTeam = teamsA.find((t) => teamsB.includes(t));
      if (sharedTeam) {
        conflicts.push({
          fixtureAId: a.id,
          fixtureBId: b.id,
          type: 'team',
          reason: `Team "${sharedTeam}" has overlapping fixtures on ${a.dateYmd} (${a.timeHm} & ${b.timeHm}).`,
        });
      }
    }
  }
  return conflicts;
}

// ============================================================================
// 4. CRICKET ENGINES (STRICT .0-.5 OVER VALIDATION, CRR/RRR, CAREER STATS)
// ============================================================================

export function parseCricketOvers(input: string | number): {
  ok: boolean;
  oversWhole: number;
  ballsInOver: number;
  totalBalls: number;
  decimalOvers: number;
  formatted: string;
  error?: string;
} {
  const raw = String(input).trim();
  if (!raw) {
    return {ok: false, oversWhole: 0, ballsInOver: 0, totalBalls: 0, decimalOvers: 0, formatted: '0.0', error: 'Overs value is required.'};
  }
  const match = raw.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) {
    return {ok: false, oversWhole: 0, ballsInOver: 0, totalBalls: 0, decimalOvers: 0, formatted: '0.0', error: 'Invalid overs notation. Use integer.balls such as 14.3.'};
  }
  const oversWhole = Number(match[1]);
  const fracStr = match[2];
  if (fracStr && fracStr.length > 1) {
    return {ok: false, oversWhole: 0, ballsInOver: 0, totalBalls: 0, decimalOvers: 0, formatted: '0.0', error: 'Cricket over balls digit must be a single digit .0 to .5.'};
  }
  const ballsInOver = fracStr ? Number(fracStr) : 0;
  if (ballsInOver < 0 || ballsInOver > 5) {
    return {
      ok: false,
      oversWhole: 0,
      ballsInOver: 0,
      totalBalls: 0,
      decimalOvers: 0,
      formatted: '0.0',
      error: `Invalid sub-over ball count ".${ballsInOver}". An over has 6 legal deliveries (.0 to .5).`,
    };
  }
  const totalBalls = oversWhole * 6 + ballsInOver;
  return {
    ok: true,
    oversWhole,
    ballsInOver,
    totalBalls,
    decimalOvers: totalBalls / 6,
    formatted: `${oversWhole}.${ballsInOver}`,
  };
}

export function ballsToCricketOvers(balls: number): string {
  const safe = Math.max(0, Math.floor(balls));
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function calculateCricketRunRates(params: {
  runs: number;
  oversStr: string;
  maxOvers: number;
  targetRuns?: number | null;
}): {
  ok: boolean;
  error?: string;
  crr: number;
  ballsBowled: number;
  ballsRemaining: number;
  oversRemainingStr: string;
  projectedScore: number;
  runsNeeded: number | null;
  rrr: number | null;
  chaseStatus: string;
} {
  const parsed = parseCricketOvers(params.oversStr);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      crr: 0,
      ballsBowled: 0,
      ballsRemaining: 0,
      oversRemainingStr: '0.0',
      projectedScore: 0,
      runsNeeded: null,
      rrr: null,
      chaseStatus: '',
    };
  }
  if (!Number.isFinite(params.runs) || params.runs < 0 || !Number.isFinite(params.maxOvers) || params.maxOvers <= 0) {
    return {
      ok: false,
      error: 'Runs must be ≥ 0 and match overs limit must be > 0.',
      crr: 0,
      ballsBowled: 0,
      ballsRemaining: 0,
      oversRemainingStr: '0.0',
      projectedScore: 0,
      runsNeeded: null,
      rrr: null,
      chaseStatus: '',
    };
  }
  const maxBalls = Math.round(params.maxOvers * 6);
  if (parsed.totalBalls > maxBalls) {
    return {
      ok: false,
      error: `Overs bowled (${parsed.formatted}) exceed maximum match overs (${params.maxOvers}).`,
      crr: 0,
      ballsBowled: parsed.totalBalls,
      ballsRemaining: 0,
      oversRemainingStr: '0.0',
      projectedScore: params.runs,
      runsNeeded: null,
      rrr: null,
      chaseStatus: '',
    };
  }
  const crr = parsed.totalBalls > 0 ? (params.runs / parsed.totalBalls) * 6 : 0;
  const ballsRemaining = maxBalls - parsed.totalBalls;
  const projectedScore = parsed.totalBalls > 0 ? Math.round(crr * params.maxOvers) : 0;

  let runsNeeded: number | null = null;
  let rrr: number | null = null;
  let chaseStatus = 'First innings / projection mode';
  if (params.targetRuns !== null && params.targetRuns !== undefined && Number.isFinite(params.targetRuns) && params.targetRuns > 0) {
    runsNeeded = Math.max(0, Math.round(params.targetRuns - params.runs));
    if (runsNeeded === 0) {
      rrr = 0;
      chaseStatus = 'Target achieved';
    } else if (ballsRemaining === 0) {
      rrr = Infinity;
      chaseStatus = `${runsNeeded} runs short — innings complete`;
    } else {
      rrr = (runsNeeded / ballsRemaining) * 6;
      chaseStatus = `Need ${runsNeeded} off ${ballsRemaining} balls (${ballsToCricketOvers(ballsRemaining)} ov)`;
    }
  }

  return {
    ok: true,
    crr,
    ballsBowled: parsed.totalBalls,
    ballsRemaining,
    oversRemainingStr: ballsToCricketOvers(ballsRemaining),
    projectedScore,
    runsNeeded,
    rrr,
    chaseStatus,
  };
}

export interface CricketInningsRecord {
  id: string;
  dateYmd: string;
  opponent: string;
  runsScored: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  notOut: boolean;
  oversBowled: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  catches: number;
  stumpings: number;
  runOuts: number;
}

export interface CricketCareerSummary {
  matches: number;
  inningsBatted: number;
  notOuts: number;
  totalRuns: number;
  totalBallsFaced: number;
  fours: number;
  sixes: number;
  highScore: number;
  highScoreNotOut: boolean;
  battingAvg: number | null;
  strikeRate: number;
  fifties: number;
  hundreds: number;
  totalBallsBowled: number;
  oversBowledFormatted: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  bowlingAvg: number | null;
  economy: number;
  bowlingSr: number | null;
  catches: number;
  stumpings: number;
  runOuts: number;
}

export function summarizeCricketCareer(records: CricketInningsRecord[]): CricketCareerSummary {
  let totalRuns = 0;
  let totalBallsFaced = 0;
  let notOuts = 0;
  let fours = 0;
  let sixes = 0;
  let highScore = -1;
  let highScoreNotOut = false;
  let fifties = 0;
  let hundreds = 0;
  let totalBallsBowled = 0;
  let maidens = 0;
  let runsConceded = 0;
  let wickets = 0;
  let catches = 0;
  let stumpings = 0;
  let runOuts = 0;
  let inningsBatted = 0;

  for (const r of records) {
    if (r.ballsFaced > 0 || r.runsScored > 0 || r.notOut) {
      inningsBatted++;
      if (r.notOut) notOuts++;
      totalRuns += r.runsScored;
      totalBallsFaced += r.ballsFaced;
      fours += r.fours;
      sixes += r.sixes;
      if (r.runsScored > highScore || (r.runsScored === highScore && r.notOut && !highScoreNotOut)) {
        highScore = r.runsScored;
        highScoreNotOut = r.notOut;
      }
      if (r.runsScored >= 100) hundreds++;
      else if (r.runsScored >= 50) fifties++;
    }
    const ov = parseCricketOvers(r.oversBowled || '0.0');
    if (ov.ok) totalBallsBowled += ov.totalBalls;
    maidens += r.maidens;
    runsConceded += r.runsConceded;
    wickets += r.wickets;
    catches += r.catches;
    stumpings += r.stumpings;
    runOuts += r.runOuts;
  }

  const dismissals = inningsBatted - notOuts;
  const battingAvg = dismissals > 0 ? totalRuns / dismissals : null;
  const strikeRate = totalBallsFaced > 0 ? (totalRuns / totalBallsFaced) * 100 : 0;
  const bowlingAvg = wickets > 0 ? runsConceded / wickets : null;
  const economy = totalBallsBowled > 0 ? (runsConceded / totalBallsBowled) * 6 : 0;
  const bowlingSr = wickets > 0 && totalBallsBowled > 0 ? totalBallsBowled / wickets : null;

  return {
    matches: records.length,
    inningsBatted,
    notOuts,
    totalRuns,
    totalBallsFaced,
    fours,
    sixes,
    highScore: Math.max(0, highScore),
    highScoreNotOut,
    battingAvg,
    strikeRate,
    fifties,
    hundreds,
    totalBallsBowled,
    oversBowledFormatted: ballsToCricketOvers(totalBallsBowled),
    maidens,
    runsConceded,
    wickets,
    bowlingAvg,
    economy,
    bowlingSr,
    catches,
    stumpings,
    runOuts,
  };
}

// ============================================================================
// 5. RACQUET & NET SPORT STATE MACHINES (WITH UNDOABLE PURE TRANSITIONS)
// ============================================================================

export interface TennisState {
  playerA: string;
  playerB: string;
  bestOfSets: 3 | 5;
  tiebreakTarget: 7 | 10;
  setsWonA: number;
  setsWonB: number;
  completedSets: Array<{a: number; b: number; tb?: string}>;
  gamesA: number;
  gamesB: number;
  pointsA: number; // 0,1,2,3 (0/15/30/40) or tiebreak points
  pointsB: number;
  inTiebreak: boolean;
  server: 'A' | 'B';
  winner: 'A' | 'B' | null;
}

export function createInitialTennisState(playerA = 'Player 1', playerB = 'Player 2', bestOfSets: 3 | 5 = 3, tiebreakTarget: 7 | 10 = 7): TennisState {
  return {
    playerA,
    playerB,
    bestOfSets,
    tiebreakTarget,
    setsWonA: 0,
    setsWonB: 0,
    completedSets: [],
    gamesA: 0,
    gamesB: 0,
    pointsA: 0,
    pointsB: 0,
    inTiebreak: false,
    server: 'A',
    winner: null,
  };
}

export function formatTennisPointLabel(state: TennisState): {labelA: string; labelB: string} {
  if (state.inTiebreak) {
    return {labelA: String(state.pointsA), labelB: String(state.pointsB)};
  }
  const map = ['0', '15', '30', '40'];
  if (state.pointsA >= 3 && state.pointsB >= 3) {
    if (state.pointsA === state.pointsB) return {labelA: '40', labelB: '40'};
    return state.pointsA > state.pointsB ? {labelA: 'AD', labelB: '40'} : {labelA: '40', labelB: 'AD'};
  }
  return {labelA: map[state.pointsA] ?? '40', labelB: map[state.pointsB] ?? '40'};
}

export function scoreTennisPoint(state: TennisState, side: 'A' | 'B'): TennisState {
  if (state.winner) return state;
  const s: TennisState = {
    ...state,
    completedSets: [...state.completedSets],
  };
  const setsToWin = Math.ceil(s.bestOfSets / 2);

  if (s.inTiebreak) {
    if (side === 'A') s.pointsA++;
    else s.pointsB++;
    const totalTb = s.pointsA + s.pointsB;
    if (totalTb % 2 === 1) s.server = s.server === 'A' ? 'B' : 'A';
    const target = s.tiebreakTarget;
    if ((s.pointsA >= target || s.pointsB >= target) && Math.abs(s.pointsA - s.pointsB) >= 2) {
      const wonA = s.pointsA > s.pointsB;
      const gA = s.gamesA + (wonA ? 1 : 0);
      const gB = s.gamesB + (wonA ? 0 : 1);
      s.completedSets.push({a: gA, b: gB, tb: `${s.pointsA}-${s.pointsB}`});
      if (wonA) s.setsWonA++;
      else s.setsWonB++;
      s.gamesA = 0;
      s.gamesB = 0;
      s.pointsA = 0;
      s.pointsB = 0;
      s.inTiebreak = false;
      s.server = s.server === 'A' ? 'B' : 'A';
      if (s.setsWonA >= setsToWin) s.winner = 'A';
      else if (s.setsWonB >= setsToWin) s.winner = 'B';
    }
    return s;
  }

  if (side === 'A') s.pointsA++;
  else s.pointsB++;

  const winGame = (s.pointsA >= 4 || s.pointsB >= 4) && Math.abs(s.pointsA - s.pointsB) >= 2;
  if (!winGame) return s;

  const wonGameA = s.pointsA > s.pointsB;
  if (wonGameA) s.gamesA++;
  else s.gamesB++;
  s.pointsA = 0;
  s.pointsB = 0;
  s.server = s.server === 'A' ? 'B' : 'A';

  if (s.gamesA === 6 && s.gamesB === 6) {
    s.inTiebreak = true;
    return s;
  }

  const winSet = (s.gamesA >= 6 || s.gamesB >= 6) && Math.abs(s.gamesA - s.gamesB) >= 2;
  if (winSet) {
    const wonSetA = s.gamesA > s.gamesB;
    s.completedSets.push({a: s.gamesA, b: s.gamesB});
    if (wonSetA) s.setsWonA++;
    else s.setsWonB++;
    s.gamesA = 0;
    s.gamesB = 0;
    if (s.setsWonA >= setsToWin) s.winner = 'A';
    else if (s.setsWonB >= setsToWin) s.winner = 'B';
  }
  return s;
}

export interface BadmintonState {
  playerA: string;
  playerB: string;
  targetPoints: number; // default 21
  capPoints: number; // default 30
  bestOfGames: 3 | 5 | 1;
  scoreA: number;
  scoreB: number;
  gamesA: number;
  gamesB: number;
  completedGames: Array<{a: number; b: number}>;
  server: 'A' | 'B';
  winner: 'A' | 'B' | null;
}

export function createInitialBadmintonState(playerA = 'Player / Pair A', playerB = 'Player / Pair B', bestOfGames: 3 | 5 | 1 = 3, targetPoints = 21, capPoints = 30): BadmintonState {
  return {
    playerA,
    playerB,
    targetPoints,
    capPoints,
    bestOfGames,
    scoreA: 0,
    scoreB: 0,
    gamesA: 0,
    gamesB: 0,
    completedGames: [],
    server: 'A',
    winner: null,
  };
}

export function scoreBadmintonPoint(state: BadmintonState, side: 'A' | 'B'): BadmintonState {
  if (state.winner) return state;
  const s: BadmintonState = {...state, completedGames: [...state.completedGames]};
  if (side === 'A') s.scoreA++;
  else s.scoreB++;
  s.server = side;

  const reachedTarget = (s.scoreA >= s.targetPoints || s.scoreB >= s.targetPoints) && Math.abs(s.scoreA - s.scoreB) >= 2;
  const reachedCap = s.scoreA >= s.capPoints || s.scoreB >= s.capPoints;
  if (reachedTarget || reachedCap) {
    const wonA = s.scoreA > s.scoreB;
    s.completedGames.push({a: s.scoreA, b: s.scoreB});
    if (wonA) s.gamesA++;
    else s.gamesB++;
    s.scoreA = 0;
    s.scoreB = 0;
    const needed = Math.ceil(s.bestOfGames / 2);
    if (s.gamesA >= needed) s.winner = 'A';
    else if (s.gamesB >= needed) s.winner = 'B';
  }
  return s;
}

export interface VolleyballState {
  teamA: string;
  teamB: string;
  bestOfSets: 3 | 5;
  standardSetTarget: number; // 25
  decidingSetTarget: number; // 15
  scoreA: number;
  scoreB: number;
  setsA: number;
  setsB: number;
  completedSets: Array<{a: number; b: number}>;
  serving: 'A' | 'B';
  rotationA: number; // 1..6
  rotationB: number; // 1..6
  timeoutsA: number;
  timeoutsB: number;
  winner: 'A' | 'B' | null;
}

export function createInitialVolleyballState(teamA = 'Team A', teamB = 'Team B', bestOfSets: 3 | 5 = 5, standardSetTarget = 25, decidingSetTarget = 15): VolleyballState {
  return {
    teamA,
    teamB,
    bestOfSets,
    standardSetTarget,
    decidingSetTarget,
    scoreA: 0,
    scoreB: 0,
    setsA: 0,
    setsB: 0,
    completedSets: [],
    serving: 'A',
    rotationA: 1,
    rotationB: 1,
    timeoutsA: 0,
    timeoutsB: 0,
    winner: null,
  };
}

export function scoreVolleyballPoint(state: VolleyballState, side: 'A' | 'B'): VolleyballState {
  if (state.winner) return state;
  const s: VolleyballState = {...state, completedSets: [...state.completedSets]};
  if (side === 'A') s.scoreA++;
  else s.scoreB++;

  if (side !== s.serving) {
    s.serving = side;
    if (side === 'A') s.rotationA = (s.rotationA % 6) + 1;
    else s.rotationB = (s.rotationB % 6) + 1;
  }

  const isDeciding = s.setsA + s.setsB === s.bestOfSets - 1;
  const target = isDeciding ? s.decidingSetTarget : s.standardSetTarget;
  if ((s.scoreA >= target || s.scoreB >= target) && Math.abs(s.scoreA - s.scoreB) >= 2) {
    const wonA = s.scoreA > s.scoreB;
    s.completedSets.push({a: s.scoreA, b: s.scoreB});
    if (wonA) s.setsA++;
    else s.setsB++;
    s.scoreA = 0;
    s.scoreB = 0;
    s.timeoutsA = 0;
    s.timeoutsB = 0;
    const needed = Math.ceil(s.bestOfSets / 2);
    if (s.setsA >= needed) s.winner = 'A';
    else if (s.setsB >= needed) s.winner = 'B';
  }
  return s;
}

export interface TableTennisState {
  playerA: string;
  playerB: string;
  bestOfGames: 3 | 5 | 7;
  gameTarget: number; // 11
  scoreA: number;
  scoreB: number;
  gamesA: number;
  gamesB: number;
  completedGames: Array<{a: number; b: number}>;
  firstServerOfGame: 'A' | 'B';
  server: 'A' | 'B';
  winner: 'A' | 'B' | null;
}

export function createInitialTableTennisState(playerA = 'Player A', playerB = 'Player B', bestOfGames: 3 | 5 | 7 = 5, gameTarget = 11): TableTennisState {
  return {
    playerA,
    playerB,
    bestOfGames,
    gameTarget,
    scoreA: 0,
    scoreB: 0,
    gamesA: 0,
    gamesB: 0,
    completedGames: [],
    firstServerOfGame: 'A',
    server: 'A',
    winner: null,
  };
}

export function computeTableTennisServer(firstServer: 'A' | 'B', scoreA: number, scoreB: number, gameTarget: number): 'A' | 'B' {
  const total = scoreA + scoreB;
  const deuceThreshold = (gameTarget - 1) * 2;
  const other = firstServer === 'A' ? 'B' : 'A';
  if (total < deuceThreshold) {
    return Math.floor(total / 2) % 2 === 0 ? firstServer : other;
  }
  const extraPoints = total - deuceThreshold;
  return extraPoints % 2 === 0 ? firstServer : other;
}

export function scoreTableTennisPoint(state: TableTennisState, side: 'A' | 'B'): TableTennisState {
  if (state.winner) return state;
  const s: TableTennisState = {...state, completedGames: [...state.completedGames]};
  if (side === 'A') s.scoreA++;
  else s.scoreB++;

  if ((s.scoreA >= s.gameTarget || s.scoreB >= s.gameTarget) && Math.abs(s.scoreA - s.scoreB) >= 2) {
    const wonA = s.scoreA > s.scoreB;
    s.completedGames.push({a: s.scoreA, b: s.scoreB});
    if (wonA) s.gamesA++;
    else s.gamesB++;
    s.scoreA = 0;
    s.scoreB = 0;
    s.firstServerOfGame = s.firstServerOfGame === 'A' ? 'B' : 'A';
    s.server = s.firstServerOfGame;
    const needed = Math.ceil(s.bestOfGames / 2);
    if (s.gamesA >= needed) s.winner = 'A';
    else if (s.gamesB >= needed) s.winner = 'B';
  } else {
    s.server = computeTableTennisServer(s.firstServerOfGame, s.scoreA, s.scoreB, s.gameTarget);
  }
  return s;
}

// ============================================================================
// 6. RACE SPLITS, ATHLETICS, FIELD EVENTS, SWIMMING, CYCLING & TRAINING LOAD
// ============================================================================

export interface RaceSplitRow {
  segmentIdx: number;
  segmentLabel: string;
  segmentKm: number;
  cumulativeKm: number;
  targetSplitSec: number;
  cumulativeSec: number;
  paceSecPerKm: number;
  actualSplitSec?: number;
  deltaSec?: number;
}

export function calculateRaceSplits(params: {
  totalDistanceKm: number;
  targetSeconds: number;
  strategy: 'even' | 'negative' | 'positive';
  splitKm: number;
  customSegmentDistancesKm?: number[];
  actualSplitSeconds?: number[];
}): RaceSplitRow[] {
  const {totalDistanceKm, targetSeconds, strategy, splitKm, customSegmentDistancesKm, actualSplitSeconds} = params;
  if (!Number.isFinite(totalDistanceKm) || totalDistanceKm <= 0 || !Number.isFinite(targetSeconds) || targetSeconds <= 0) {
    return [];
  }

  let segments: number[] = [];
  if (customSegmentDistancesKm && customSegmentDistancesKm.length > 0) {
    segments = customSegmentDistancesKm.filter((d) => Number.isFinite(d) && d > 0);
  } else {
    const step = Math.max(0.1, splitKm || 1);
    let rem = totalDistanceKm;
    while (rem > 1e-6) {
      const seg = Math.min(step, rem);
      segments.push(Number(seg.toFixed(4)));
      rem -= seg;
    }
  }
  if (segments.length === 0) return [];

  const totalDist = segments.reduce((s, d) => s + d, 0);
  const avgPace = targetSeconds / totalDist;
  const n = segments.length;

  // Apply gentle linear +/- 2.5% slope across segments while preserving exact sum = targetSeconds
  const rawTimes = segments.map((seg, i) => {
    const frac = n <= 1 ? 0 : (i / (n - 1)) - 0.5; // -0.5 to +0.5
    const mult = strategy === 'negative' ? 1 - 0.05 * frac : strategy === 'positive' ? 1 + 0.05 * frac : 1;
    return seg * avgPace * mult;
  });
  const rawSum = rawTimes.reduce((s, t) => s + t, 0);
  const scale = rawSum > 0 ? targetSeconds / rawSum : 1;

  let cumKm = 0;
  let cumSec = 0;
  return segments.map((seg, idx) => {
    const targetSplitSec = rawTimes[idx] * scale;
    cumKm += seg;
    cumSec += targetSplitSec;
    const actual = actualSplitSeconds?.[idx];
    return {
      segmentIdx: idx + 1,
      segmentLabel: `${cumKm.toFixed(2)} km`,
      segmentKm: seg,
      cumulativeKm: cumKm,
      targetSplitSec,
      cumulativeSec: cumSec,
      paceSecPerKm: seg > 0 ? targetSplitSec / seg : 0,
      actualSplitSec: Number.isFinite(actual) ? actual : undefined,
      deltaSec: Number.isFinite(actual) && actual !== undefined ? actual - targetSplitSec : undefined,
    };
  });
}

export function calculateRiegelProjection(d1Meters: number, t1Seconds: number, d2Meters: number, exponent = 1.06): number {
  if (d1Meters <= 0 || t1Seconds <= 0 || d2Meters <= 0) return 0;
  return t1Seconds * Math.pow(d2Meters / d1Meters, exponent);
}

export interface LongJumpAttempt {
  value: number | null; // meters (null if foul/pass)
  status: 'valid' | 'X' | '-';
  wind?: number | null;
}

export interface LongJumpAthleteRow {
  id: string;
  name: string;
  attempts: LongJumpAttempt[];
}

export function evaluateLongJumpCompetition(athletes: LongJumpAthleteRow[]): Array<LongJumpAthleteRow & {
  bestLegalM: number | null;
  secondBestM: number | null;
  rank: number | null;
}> {
  const scored = athletes.map((a) => {
    const legalVals = a.attempts
      .filter((att) => att.status === 'valid' && att.value !== null && Number.isFinite(att.value))
      .map((att) => att.value as number)
      .sort((x, y) => y - x);
    return {
      ...a,
      bestLegalM: legalVals[0] ?? null,
      secondBestM: legalVals[1] ?? null,
      rank: null as number | null,
    };
  });

  scored.sort((a, b) => {
    if (a.bestLegalM === null && b.bestLegalM === null) return a.name.localeCompare(b.name);
    if (a.bestLegalM === null) return 1;
    if (b.bestLegalM === null) return -1;
    if (b.bestLegalM !== a.bestLegalM) return b.bestLegalM - a.bestLegalM;
    const sA = a.secondBestM ?? -1;
    const sB = b.secondBestM ?? -1;
    return sB - sA;
  });

  let currentRank = 1;
  for (let i = 0; i < scored.length; i++) {
    if (scored[i].bestLegalM === null) {
      scored[i].rank = null;
      continue;
    }
    if (
      i > 0 &&
      scored[i].bestLegalM === scored[i - 1].bestLegalM &&
      scored[i].secondBestM === scored[i - 1].secondBestM
    ) {
      scored[i].rank = scored[i - 1].rank;
    } else {
      scored[i].rank = currentRank;
    }
    currentRank++;
  }
  return scored;
}

export type HighJumpMark = '' | 'O' | 'X' | '-';

export interface HighJumpAthlete {
  id: string;
  name: string;
  openingHeightIdx: number;
  // Map heightIdx -> string up to 3 attempts, e.g. 'XO', 'XXX', 'O', '-'
  cells: Record<number, string>;
}

export interface HighJumpEvaluatedAthlete {
  id: string;
  name: string;
  highestClearedM: number | null;
  highestClearedIdx: number;
  missesAtClearedHeight: number;
  totalMissesOverall: number;
  eliminated: boolean;
  consecutiveMisses: number;
  statusText: string;
  rank: number | null;
  tiedForFirst: boolean;
}

export function evaluateHighJumpCompetition(
  barHeightsM: number[],
  athletes: HighJumpAthlete[]
): HighJumpEvaluatedAthlete[] {
  const evaluated = athletes.map((a) => {
    let highestClearedIdx = -1;
    let consecutiveMisses = 0;
    let eliminated = false;

    for (let h = 0; h < barHeightsM.length; h++) {
      if (h < a.openingHeightIdx) continue;
      const seq = (a.cells[h] || '').toUpperCase();
      for (const ch of seq) {
        if (ch === 'X') {
          consecutiveMisses++;
          if (consecutiveMisses >= 3) {
            eliminated = true;
            break;
          }
        } else if (ch === 'O') {
          consecutiveMisses = 0;
          highestClearedIdx = h;
        }
        // '-' preserves prior consecutiveMisses count until next attempt or 3 misses
      }
      if (eliminated) break;
    }

    const highestClearedM = highestClearedIdx >= 0 ? barHeightsM[highestClearedIdx] : null;
    const seqAtTop = highestClearedIdx >= 0 ? (a.cells[highestClearedIdx] || '').toUpperCase() : '';
    const missesAtClearedHeight = (seqAtTop.match(/X/g) || []).length;

    // WA countback rule: total failures at and below the height last cleared (excludes misses on un-cleared final bar)
    let totalMissesOverall = 0;
    if (highestClearedIdx >= 0) {
      for (let h = a.openingHeightIdx; h <= highestClearedIdx; h++) {
        const seq = (a.cells[h] || '').toUpperCase();
        totalMissesOverall += (seq.match(/X/g) || []).length;
      }
    }

    const statusText = highestClearedM === null
      ? (eliminated ? 'NM (No Mark)' : 'Active / No Clear')
      : `${highestClearedM.toFixed(2)} m${eliminated ? ' (Elim)' : ''}`;

    return {
      id: a.id,
      name: a.name,
      highestClearedM,
      highestClearedIdx,
      missesAtClearedHeight,
      totalMissesOverall,
      eliminated,
      consecutiveMisses,
      statusText,
      rank: null as number | null,
      tiedForFirst: false,
    };
  });

  evaluated.sort((a, b) => {
    if (a.highestClearedM === null && b.highestClearedM === null) return a.name.localeCompare(b.name);
    if (a.highestClearedM === null) return 1;
    if (b.highestClearedM === null) return -1;
    if (b.highestClearedM !== a.highestClearedM) return b.highestClearedM - a.highestClearedM;
    if (a.missesAtClearedHeight !== b.missesAtClearedHeight) return a.missesAtClearedHeight - b.missesAtClearedHeight;
    if (a.totalMissesOverall !== b.totalMissesOverall) return a.totalMissesOverall - b.totalMissesOverall;
    return a.name.localeCompare(b.name);
  });

  let pos = 1;
  for (let i = 0; i < evaluated.length; i++) {
    const cur = evaluated[i];
    if (cur.highestClearedM === null) {
      cur.rank = null;
      continue;
    }
    const prev = evaluated[i - 1];
    if (
      prev &&
      prev.highestClearedM === cur.highestClearedM &&
      prev.missesAtClearedHeight === cur.missesAtClearedHeight &&
      prev.totalMissesOverall === cur.totalMissesOverall
    ) {
      cur.rank = prev.rank;
      if (cur.rank === 1) {
        cur.tiedForFirst = true;
        prev.tiedForFirst = true;
      }
    } else {
      cur.rank = pos;
    }
    pos++;
  }

  return evaluated;
}

export function calculateSwimmingPace(params: {
  distanceM: number;
  timeSec: number;
  poolLengthM: number;
  css400Sec?: number;
  css200Sec?: number;
}): {
  pacePer100mSec: number;
  pacePer100ydSec: number;
  speedMs: number;
  poolLengths: number;
  secPerLength: number;
  cssPer100mSec: number | null;
} {
  const {distanceM, timeSec, poolLengthM, css400Sec, css200Sec} = params;
  const pacePer100mSec = distanceM > 0 && timeSec > 0 ? (timeSec / distanceM) * 100 : 0;
  const pacePer100ydSec = pacePer100mSec * 0.9144;
  const speedMs = distanceM > 0 && timeSec > 0 ? distanceM / timeSec : 0;
  const poolLengths = poolLengthM > 0 ? distanceM / poolLengthM : 0;
  const secPerLength = poolLengths > 0 ? timeSec / poolLengths : 0;

  let cssPer100mSec: number | null = null;
  if (css400Sec && css200Sec && css400Sec > css200Sec) {
    const cssSpeed = (400 - 200) / (css400Sec - css200Sec);
    if (cssSpeed > 0) cssPer100mSec = 100 / cssSpeed;
  }

  return {pacePer100mSec, pacePer100ydSec, speedMs, poolLengths, secPerLength, cssPer100mSec};
}

export function calculateCyclingPerformance(params: {
  distanceKm: number;
  durationSec: number;
  chainringTeeth: number;
  cogTeeth: number;
  wheelCircumMm: number;
  cadenceRpm: number;
  riderKg: number;
  bikeKg: number;
  gradientPct: number;
  wattsInput: number;
}): {
  speedKmh: number;
  speedMph: number;
  paceMinPerKm: number;
  gearRatio: number;
  developmentM: number;
  gearInches: number;
  cadenceSpeedKmh: number;
  wattsPerKg: number;
  estimatedSteadyWatts: number;
} {
  const {distanceKm, durationSec, chainringTeeth, cogTeeth, wheelCircumMm, cadenceRpm, riderKg, bikeKg, gradientPct, wattsInput} = params;
  const speedKmh = durationSec > 0 ? (distanceKm / durationSec) * 3600 : 0;
  const speedMph = speedKmh * 0.621371;
  const paceMinPerKm = distanceKm > 0 ? (durationSec / 60) / distanceKm : 0;
  const gearRatio = cogTeeth > 0 ? chainringTeeth / cogTeeth : 0;
  const developmentM = gearRatio * (wheelCircumMm / 1000);
  const wheelDiaInches = (wheelCircumMm / Math.PI) / 25.4;
  const gearInches = gearRatio * wheelDiaInches;
  const cadenceSpeedKmh = (cadenceRpm * developmentM * 60) / 1000;
  const wattsPerKg = riderKg > 0 ? wattsInput / riderKg : 0;

  // Simplified steady-state power model: P = v * (m*g*(grade + Crr) + 0.5*rho*CdA*v^2) / drivetrain
  const v = speedKmh / 3.6;
  const totalMass = Math.max(20, riderKg + bikeKg);
  const gradeRad = Math.atan((gradientPct || 0) / 100);
  const fGravity = totalMass * 9.80665 * Math.sin(gradeRad);
  const fRolling = totalMass * 9.80665 * Math.cos(gradeRad) * 0.0045;
  const fAero = 0.5 * 1.225 * 0.34 * v * v;
  const rawPower = v > 0 ? ((fGravity + fRolling + fAero) * v) / 0.97 : 0;

  return {
    speedKmh,
    speedMph,
    paceMinPerKm,
    gearRatio,
    developmentM,
    gearInches,
    cadenceSpeedKmh,
    wattsPerKg,
    estimatedSteadyWatts: Math.max(0, rawPower),
  };
}

export interface TrainingLoadSession {
  id: string;
  kind: 'b13_training_load';
  dateYmd: string;
  sport: string;
  durationMin: number;
  rpe: number; // 1..10
  srpeLoad: number;
  notes: string;
  createdAt: number;
}

export function summarizeTrainingLoad(sessions: TrainingLoadSession[], refDateYmd: string): {
  acute7d: number;
  chronicWeekly28d: number;
  ratio: number | null;
  totalLoad: number;
  totalMinutes: number;
  weeklySeries: Array<{weekLabel: string; load: number}>;
} {
  const refMs = Date.parse(`${refDateYmd}T23:59:59Z`);
  let acute7d = 0;
  let load28d = 0;
  let totalLoad = 0;
  let totalMinutes = 0;
  const buckets = [0, 0, 0, 0]; // W-3, W-2, W-1, Current 7d

  for (const s of sessions) {
    const load = s.durationMin * s.rpe;
    totalLoad += load;
    totalMinutes += s.durationMin;
    const ms = Date.parse(`${s.dateYmd}T12:00:00Z`);
    if (!Number.isFinite(ms) || !Number.isFinite(refMs)) continue;
    const daysAgo = (refMs - ms) / 86400000;
    if (daysAgo >= 0 && daysAgo < 7) {
      acute7d += load;
      buckets[3] += load;
    } else if (daysAgo >= 7 && daysAgo < 14) {
      buckets[2] += load;
    } else if (daysAgo >= 14 && daysAgo < 21) {
      buckets[1] += load;
    } else if (daysAgo >= 21 && daysAgo < 28) {
      buckets[0] += load;
    }
    if (daysAgo >= 0 && daysAgo < 28) {
      load28d += load;
    }
  }

  const chronicWeekly28d = load28d / 4;
  const ratio = chronicWeekly28d > 0 ? acute7d / chronicWeekly28d : null;
  const weeklySeries = [
    {weekLabel: '4 wks ago', load: buckets[0]},
    {weekLabel: '3 wks ago', load: buckets[1]},
    {weekLabel: 'Last wk', load: buckets[2]},
    {weekLabel: 'This wk', load: buckets[3]},
  ];

  return {acute7d, chronicWeekly28d, ratio, totalLoad, totalMinutes, weeklySeries};
}
