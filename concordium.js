// concordium.js — Concordium Trusted Agents layer for GovMind.
//
// What is LIVE here (verified against official Concordium / Encode Club docs,
// researched 2026-12-05 — see README "Concordium Trusted Agents"):
//   * Agent Card served at /.well-known/agent-card.json (A2A-compatible shape).
//   * Badge / Agent Card verification via the hosted Agent Registry MCP
//     server REST endpoints (no auth): GET /v1/check-badge/{badge},
//     GET /v1/verify-agent-card/{badge}, GET /v1/get-badge-JSON/{badge}.
//     Base URL: https://agent-registry-mcp.concordium.com
//     Docs: https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html
//   * Hash-chained local decision log (./concordium-decisions.json) recording
//     proposal ID + both AI verdicts + payout outcome, for EU AI Act Art. 12
//     accountability. This is an OFF-CHAIN audit trail, not an on-chain anchor.
//   * Testnet faucet + explorer links (see README).
//
// What is a clearly-marked STUB (do NOT present as working until verified):
//   * x402 payouts — no hosted Concordium x402 facilitator URL is confirmed
//     in official docs, and no testnet PLT settlement asset is verified.
//     executeX402Payout() throws until X402_ENABLED=true AND a facilitator
//     URL is set AND a live settlement has been observed. server.js falls
//     back to the live Circle/USDC payout in that case.
//   * Concordium ID / Verify and Access gating — verifyIdentity() returns
//     { enabled: false, status: 'not_configured' } unless
//     CONCORDIUM_VERIFY_ACCESS_ENABLED=true, in which case it posts to the
//     hosted testnet verifier. Full gating needs every user to hold a
//     Concordium wallet/ID, which is the mainnet path-to-production.
//   * Testnet Agent Registry contract addresses — NOT hardcoded. Mainnet
//     CIS-8004 <10082, 0> / CIS-8 <10081, 0> are the only officially
//     published addresses; testnet values must be confirmed via the MCP
//     `contract_info` tool (network=testnet) and set via env vars.
//   * A testnet "Verified by Concordium" badge demonstrates the plumbing
//     only — testnet identities are issued without verification, so it does
//     NOT prove a real verified human behind the agent.
//
// No new npm dependencies: this module uses only global fetch + node:crypto.
import fs from 'fs';
import crypto from 'crypto';

const DECISIONS_FILE = './concordium-decisions.json';

export function getConcordiumConfig() {
  return {
    network: process.env.CONCORDIUM_NETWORK || 'testnet',
    mcpBaseUrl: process.env.CONCORDIUM_MCP_BASE_URL || 'https://agent-registry-mcp.concordium.com',
    agentCardUrl: process.env.CONCORDIUM_AGENT_CARD_URL || '',
    ownerAccount: process.env.CONCORDIUM_AGENT_OWNER_ACCOUNT || '',
    badge: process.env.CONCORDIUM_AGENT_BADGE || '',
    cis8004Contract: process.env.CONCORDIUM_CIS8004_CONTRACT || '',
    cis8Contract: process.env.CONCORDIUM_CIS8_CONTRACT || '',
    grpcEndpoint: process.env.CONCORDIUM_GRPC_ENDPOINT || 'grpc.testnet.concordium.com:20000',
    ccdexplorerUrl: process.env.CONCORDIUM_CCDEXPLORER_URL || 'https://ccdexplorer.io/testnet',
    verifyAccessEnabled: process.env.CONCORDIUM_VERIFY_ACCESS_ENABLED === 'true',
    verifierUrl: process.env.CONCORDIUM_VERIFIER_URL || 'https://web3id-verifier.testnet.concordium.com/v0/verify',
    payoutMode: process.env.CONCORDIUM_PAYOUT_MODE || 'circle',
    x402Enabled: process.env.X402_ENABLED === 'true',
    x402FacilitatorUrl: process.env.X402_FACILITATOR_URL || '',
  };
}

// A2A-compatible Agent Card for GovMind.
// Served byte-stable at /.well-known/agent-card.json. The SHA-256 hash of
// these exact served bytes is what gets stored on-chain as metadata_hash
// when the agent is registered, so do not edit this output casually after
// registration — re-anchor with build_set_agent_uri if it changes.
// Sources:
// https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html
// https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html
export function getAgentCard() {
  const config = getConcordiumConfig();
  const card = {
    name: 'GovMind',
    description:
      'Autonomous AI DAO treasury: two OpenAI agents (GPT-4o + GPT-4o-mini) evaluate grant proposals and, on dual approval, autonomously execute a USDC micro-grant payout. Registered for the Concordium Trusted Agents Hackathon.',
    url: config.agentCardUrl || undefined,
    version: '1.0.0',
    provider: { organization: 'GovMind', url: config.agentCardUrl || undefined },
    skills: [
      { id: 'evaluate-proposal', name: 'Evaluate grant proposal', description: 'Dual-model AI evaluation of a DAO grant proposal, returning APPROVE or REJECT with reasoning.', tags: ['governance', 'evaluation'] },
      { id: 'autonomous-payout', name: 'Autonomous USDC payout', description: 'On dual approval, execute a USDC micro-grant payout from the DAO treasury wallet.', tags: ['payments', 'treasury'] },
      { id: 'concordium-badge-check', name: 'Concordium badge check', description: 'Verify this agent\u2019s Verified by Concordium badge via the Agent Registry MCP server.', tags: ['identity', 'verification'] },
    ],
    services: [
      { name: 'govmind-api', url: process.env.VITE_API_URL || 'https://govmind-gg3h.onrender.com' },
    ],
    capabilities: { extensions: [] },
  };
  if (config.badge) {
    // Verified by Concordium badge, A2A extension — verbatim shape from
    // GET /v1/get-badge-JSON/{badge}. All on-chain references are CAIP
    // identifiers inside `params`; the legacy top-level `concordium` block
    // is intentionally NOT added (docs: delete it when re-anchoring).
    const chain = 'ccd:4221332d34e1694168c2a0c0b3fd0f27'; // testnet genesis prefix
    card.capabilities.extensions.push({
      uri: 'https://docs.concordium.com/a2a-extensions/concordium-badge/v1',
      description: 'Verified by Concordium badge — on-chain agent identity in a CIS-8004 registry',
      required: false,
      params: {
        tokenAddress: `${chain}/cis-2:${config.badge}`,
        owner: { account: `${chain}:${config.ownerAccount}` },
        agentWallet: `${chain}:${config.ownerAccount}`,
        contracts: {
          cis8004: `${chain}:12802.0`,
          cis8: `${chain}:12801.0`,
        },
        verify: 'Resolve tokenAddress via CIS-8004 agent_of; confirm owner + status=Active + card SHA-256 == metadata_hash.',
        verification: {
          service: 'Concordium Agent Registry',
          verifyUrl: `${config.mcpBaseUrl}/v1/badge-check/${encodeURIComponent(config.badge)}`,
          mcp: `${config.mcpBaseUrl}/mcp`,
          docs: 'https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/concordium-badge.html',
        },
      },
    });
    card.registrations = [{ agentId: 2020, agentRegistry: `${chain}:12802.0` }];
  }
  return card;
}

async function mcpGet(path, timeoutMs = 8000) {
  const config = getConcordiumConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${config.mcpBaseUrl}${path}`, { signal: controller.signal });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

// Live badge check against the hosted Agent Registry MCP server.
// Returns { ok, ... } — callers must treat ok === false as "not verified",
// never as proof of verification. Network is passed as a query parameter
// per the hackathon research notes; confirm against the MCP /openapi.json
// if the hosted service ever rejects it.
export async function checkBadge(badge) {
  const config = getConcordiumConfig();
  if (!badge) throw new Error('No badge configured (CONCORDIUM_AGENT_BADGE is empty).');
  return mcpGet(`/v1/check-badge/${encodeURIComponent(badge)}?network=${encodeURIComponent(config.network)}`);
}

export async function verifyAgentCard(badge) {
  if (!badge) throw new Error('No badge configured (CONCORDIUM_AGENT_BADGE is empty).');
  return mcpGet(`/v1/verify-agent-card/${encodeURIComponent(badge)}`);
}

export async function getBadgeJson(badge) {
  if (!badge) throw new Error('No badge configured (CONCORDIUM_AGENT_BADGE is empty).');
  return mcpGet(`/v1/get-badge-JSON/${encodeURIComponent(badge)}`);
}

// --- Hash-chained decision log (EU AI Act Art. 12 accountability) ---------
async function readDecisionsFile() {
  try {
    return JSON.parse(await fs.promises.readFile(DECISIONS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

export async function readDecisions() {
  return readDecisionsFile();
}

function hashEntry(prevHash, entry) {
  return crypto.createHash('sha256').update(`${prevHash}:${JSON.stringify(entry)}`).digest('hex');
}

// Append one decision to the local audit trail. Returns the stored entry.
// This is OFF-CHAIN: it proves the sequence of GovMind's own decisions, it
// does not anchor anything on Concordium. Do not present it as on-chain proof.
export async function recordDecision({ proposalId, creator, title, status, payoutMethod, txId, agent1, agent2 }) {
  const config = getConcordiumConfig();
  const decisions = await readDecisionsFile();
  const prevHash = decisions.length ? decisions[decisions.length - 1].hash : '0'.repeat(64);
  const entry = {
    id: decisions.length + 1,
    timestamp: new Date().toISOString(),
    proposalId: Number(proposalId),
    creator: creator || null,
    title: title || null,
    status,
    payoutMethod: payoutMethod || null,
    txId: txId || null,
    agent1: agent1 || null,
    agent2: agent2 || null,
    badge: config.badge || null,
    network: config.network,
    ccdexplorerUrl: config.ccdexplorerUrl,
    prevHash,
  };
  entry.hash = hashEntry(prevHash, entry);
  decisions.push(entry);
  await fs.promises.writeFile(DECISIONS_FILE, JSON.stringify(decisions, null, 2));
  let badgeStatus = config.badge ? 'badge_configured' : 'badge_not_configured';
  if (config.badge) {
    try {
      const check = await checkBadge(config.badge);
      badgeStatus = check.ok ? 'badge_verified' : 'badge_check_failed';
    } catch {
      badgeStatus = 'badge_check_error';
    }
  }
  return { ...entry, badgeStatus };
}

// --- Concordium ID / Verify and Access (stub until configured) ------------
export async function verifyIdentity({ walletAddress, presentation } = {}) {
  const config = getConcordiumConfig();
  if (!config.verifyAccessEnabled) {
    return {
      enabled: false,
      status: 'not_configured',
      message:
        'Concordium ID verification is not configured (CONCORDIUM_VERIFY_ACCESS_ENABLED is not "true"). ' +
        'Submission is NOT blocked. To enable it, follow the Verify and Access tutorial ' +
        '(https://docs.concordium.com/en/mainnet/tutorials/verify-access/ui-integration.html) and set the verifier URL.',
      walletAddress: walletAddress || null,
    };
  }
  if (!presentation) {
    return {
      enabled: true,
      status: 'presentation_required',
      message: 'No verifiable presentation was provided. Connect a Concordium wallet and present the requested attribute proof.',
      walletAddress: walletAddress || null,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(config.verifierUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ presentation, walletAddress }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    return { enabled: true, status: res.ok ? 'verified' : 'rejected', verifierStatus: res.status, detail: data, walletAddress: walletAddress || null };
  } catch (err) {
    return { enabled: true, status: 'error', error: err.message, walletAddress: walletAddress || null };
  } finally {
    clearTimeout(timer);
  }
}

// --- x402 payouts (STUB — see the header comment) -------------------------
// DO NOT present this as a working payment path. It throws in every case
// until a hosted Concordium x402 facilitator URL and a testnet PLT
// settlement asset are confirmed from official sources AND a live testnet
// settlement has been observed. server.js catches this and falls back to
// the live Circle/USDC payout.
export async function executeX402Payout(destinationAddress, amount) {
  const config = getConcordiumConfig();
  if (!config.x402Enabled) {
    throw new Error('x402 payouts are not enabled (X402_ENABLED is not "true"). No hosted Concordium x402 facilitator URL is confirmed in official docs yet.');
  }
  if (!config.x402FacilitatorUrl) {
    throw new Error('x402 payouts are enabled but X402_FACILITATOR_URL is empty. Confirm the facilitator URL from the official @x402/concordium README or Concordium Discord first.');
  }
  throw new Error(
    'x402 payout path is a stub: facilitator is configured but no live testnet settlement has been observed for GovMind. ' +
      'Settle a test payment manually, verify it on CCDExplorer, then replace this stub with the real @x402/concordium client call.'
  );
}
