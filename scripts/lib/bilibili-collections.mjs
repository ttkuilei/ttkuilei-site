const SEASON_IDS = {
  "clips-mystery": "7677686",
  projects: "7677945",
  "clips-speedrun": "7677627",
  "aa-26": "8459699",
  "aa-264": "9822574",
  "any-pb": "7677769",
  "pig-route": "9126993",
  "bac-solo": "8897216",
  "aa-261": "8513743",
  "bac-coop": "8574596",
  "points-race": "8000603",
  "bingo-pb": "7678029",
  "aa-12110": "7677829",
  "bingo-noreset": "7677890"
};

export function collectionSeasonId(collection) {
  return String(collection?.seasonId || SEASON_IDS[collection?.id] || "");
}
