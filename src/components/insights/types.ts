export interface GraveyardRow {
  userId: string;
  displayName: string;
  slotNumber: number;
  multiplier: number;
  isLocked: boolean;
  lockedCastawayId: string | null;
  lockedCastawayName: string | null;
  lockedCastawayHeadshotUrl: string | null;
  lockedInEpisodeNumber: number | null;
  exitType: string | null;
  remainingPowerPct: number;
  openSlotsCount: number;
  totalSlotsCount: number;
}

export interface StandingsHistoryRow {
  episodeNumber: number;
  episodeTitle: string | null;
  userId: string;
  displayName: string;
  episodePoints: number;
  cumulativePoints: number;
  rank: number;
}

export interface ConsensusDeltaRow {
  episodeNumber: number;
  castawayId: string;
  castawayName: string;
  tribeName: string | null;
  tribeColor: string | null;
  userId: string;
  displayName: string;
  userSlot: number;
  consensusAvgSlot: number;
  boldnessDelta: number;
  playerCount: number;
}

export interface CastawayValueRow {
  castawayId: string;
  castawayName: string;
  tribeName: string | null;
  tribeColor: string | null;
  isEliminated: boolean;
  exitEpisodeNumber: number | null;
  challengePoints: number;
  survivalPoints: number;
  twistPoints: number;
  manualPoints: number;
  totalPoints: number;
  episodesPlayed: number;
  avgPointsPerEpisode: number;
}

export interface TribeDominanceRow {
  episodeNumber: number;
  tribeId: string;
  tribeName: string;
  tribeColor: string;
  isMergedTribe: boolean;
  memberCount: number;
  totalPoints: number;
  challengePoints: number;
  survivalPoints: number;
  twistPoints: number;
  pointsPerMember: number;
}