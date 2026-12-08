// Concordium client for the GovMind frontend.
// Mirrors the existing pattern in genlayerService.js: the API lives on the
// Render backend, not on the Vite dev server.
const API_BASE = import.meta.env.VITE_API_URL || 'https://govmind-gg3h.onrender.com'

async function getJson(path, options) {
  const res = await fetch(`${API_BASE}${path}`, options)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed: ${res.status}`)
  return data
}

export function getAgentCard() {
  return getJson('/.well-known/agent-card.json')
}

export function getConcordiumStatus() {
  return getJson('/api/concordium/status')
}

export function getConcordiumDecisions() {
  return getJson('/api/concordium/decisions')
}

export function verifyConcordiumIdentity(walletAddress, presentation) {
  return getJson('/api/concordium/verify-identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress, presentation }),
  })
}
