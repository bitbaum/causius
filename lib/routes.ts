/**
 * Every internal href, once. Fleet nav contract rule 6: an internal link that
 * is typed out in a component is a link nobody finds when the route moves.
 */
export const ROUTES = {
  home: "/",
  matters: "/matters",
  roomInvite: (id: string) => `/matters/invite/${id}`,
  matterById: (id: string) => `/matters/${id}`,
  cases: "/cases",
  newCase: "/cases/new",
  sampleCase: "/cases/sample",
  caseById: (id: string) => `/cases/${id}`,
  stopped: "/stopped",
  rights: "/rights",
  settlement: "/settlement",
  settlementRoom: (id: string) => `/settlement/room/${id}`,
  clause: "/clause",
  forClients: "/for-clients",
  forLawyers: "/for-lawyers",
  helpers: "/helpers",
  helperById: (id: string) => `/helpers/${id}`,
  helperDesk: "/helper",
  review: "/review",
  manage: "/manage",
  verify: "/verify",
  settings: "/settings",
  ownModel: "/settings#ai",
  platform: "/platform",
  security: "/security",
  ecosystem: "/ecosystem",
  account: "/account",
  signIn: "/sign-in",
  signUp: "/sign-up",
  authError: "/auth/error",
  roadmap: "/roadmap",
  changelog: "/changelog",
  investors: "/investors",
} as const;

/**
 * Where to go after signing in. Anything that is not a path on this site goes
 * to the matters page: a sign-in link must never be an open redirect.
 */
export function safeNext(value: string | null | undefined): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return ROUTES.matters;
  }
  return value;
}

export const API = {
  analyze: "/api/analyze",
  settlement: "/api/settlement",
  settlementRooms: "/api/settlement/rooms",
  settlementRoom: (id: string) => `/api/settlement/rooms/${id}`,
  settlementRoomClaim: (id: string) => `/api/settlement/rooms/${id}/claim`,
  settlementRoomSubmit: (id: string) => `/api/settlement/rooms/${id}/submit`,
  settlementRoomRun: (id: string) => `/api/settlement/rooms/${id}/run`,
  settlementRoomDecide: (id: string) => `/api/settlement/rooms/${id}/decide`,
  extractPdf: "/api/extract-pdf",
  modelCheck: "/api/model/check",
  health: "/api/health",
  matters: "/api/matters",
  matterFromCase: "/api/matters/from-case",
  matter: (id: string) => `/api/matters/${id}`,
  matterRoom: (id: string) => `/api/matters/${id}/room`,
  matterContacts: (id: string) => `/api/matters/${id}/contacts`,
  roomInvite: (id: string) => `/api/room-invites/${id}`,
  matterMessages: (id: string) => `/api/matters/${id}/messages`,
  matterTurnRetry: (id: string) => `/api/matters/${id}/turns/retry`,
  matterTurnCancel: (id: string) => `/api/matters/${id}/turns/cancel`,
  transcribe: "/api/transcribe",
  models: "/api/models",
  matterPages: (id: string) => `/api/matters/${id}/pages`,
  matterDocuments: (id: string) => `/api/matters/${id}/documents`,
  matterDocument: (id: string, doc: string) => `/api/matters/${id}/documents/${doc}`,
  matterItem: (id: string, item: string) => `/api/matters/${id}/items/${item}`,
  matterItems: (id: string) => `/api/matters/${id}/items`,
  matterApproval: (id: string, approval: string) => `/api/matters/${id}/approvals/${approval}`,
  matterEngagements: (id: string) => `/api/matters/${id}/engagements`,
  matterEngagement: (id: string, engagement: string) => `/api/matters/${id}/engagements/${engagement}`,
  matterLeave: (id: string) => `/api/matters/${id}/leave`,
  matterReview: (id: string) => `/api/matters/${id}/review`,
  helpers: "/api/helpers",
  helper: "/api/helper",
  helperCredentials: "/api/helper/credentials",
  helperCredential: (id: string) => `/api/helper/credentials/${id}`,
  helperRequests: "/api/helper/requests",
  helperRequest: (id: string) => `/api/helper/requests/${id}`,
  review: "/api/review",
  reviewDecision: (id: string) => `/api/review/${id}`,
  verify: "/api/credentials/verify",
  jwks: "/.well-known/jwks.json",
} as const;

/** The three planes this product sits on, and its own repository. */
/**
 * `repo` and `license` are null while the source is not reliably reachable for
 * a visitor: the forge (git.orangecat.ch/bitbaum/causius) timed out once and
 * took 8.4 s once in six tries on 2026-12-06, and a link that sometimes hangs
 * is a dead link. Every place that renders one renders nothing for null. Set
 * them again when the forge answers reliably; not to a GitHub address.
 */
export const EXTERNAL: {
  repo: string | null;
  license: string | null;
  orangecat: string;
  orangecatOfferService: string;
  loki: string;
  solon: string;
} = {
  repo: null,
  orangecat: "https://orangecat.ch",
  orangecatOfferService: "https://orangecat.ch/dashboard/services/create",
  loki: "https://loki.orangecat.ch",
  solon: "https://solon.orangecat.ch",
  license: null,
};
