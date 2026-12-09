# GovMind: Autonomous AI DAO Treasury

GovMind is a fully functional, decentralized grant proposal system built on the **Arc Testnet**. It demonstrates a revolutionary "Agentic Economy" where AI agents independently evaluate public goods proposals and autonomously execute stablecoin payouts without human intervention.

## 🚀 Key Features

*   **Circle User-Controlled Wallets**: Frictionless onboarding. Users authenticate via an Email OTP to generate a non-custodial Smart Contract Wallet (SCA).
*   **Arc Testnet Smart Contracts**: Proposals are submitted directly to the blockchain, requiring users to pay native gas. This provides an immutable record and economic friction against spam.
*   **Multi-Agent Consensus**: Dual AI evaluation using **OpenAI GPT-4o** (evaluator) and **OpenAI GPT-4o-mini** (skeptical risk / prompt-injection auditor). Both models must independently agree to approve a proposal. See the trade-off note in [Security](#-security--sybil-resistance): both judges now share one provider.
*   **Concordium Trusted Agents**: GovMind's Agent Card is served at `/.well-known/agent-card.json`, every decision is appended to a hash-chained audit trail, and the Verified by Concordium badge is checked live via the Agent Registry MCP server. See [Concordium Trusted Agents](#-concordium-trusted-agents) for what is live vs stub.
*   **Circle Developer-Controlled Wallets**: If consensus is reached, the backend securely signs a programmatic transaction using the DAO's treasury wallet to execute a USDC micro-grant payout.

## 🏗️ Architecture

1.  **Frontend (React + Vite + TailwindCSS)**: Handles user onboarding via Circle Web3 Services SDK and provides the UI for submitting proposals.
2.  **Smart Contract (Solidity)**: Hosted on the Arc Testnet. Emits `ProposalSubmitted` events that act as un-censorable triggers.
3.  **Backend (Node.js + Express)**: Listens to the blockchain via `ethers.js`. Coordinates the two OpenAI API calls. Interacts with the Circle Developer API to process treasury payouts. The Concordium layer lives in `concordium.js` (Agent Card, badge checks, decision trail; x402 + ID gating are documented stubs).

## 🛠️ Tech Stack

*   **Frontend**: React, Vite, Tailwind CSS, Lucide React
*   **Backend**: Node.js, Express, Ethers.js (v6)
*   **Web3 Infrastructure**: Arc Testnet, Solidity
*   **Wallet Services**: Circle Web3 Programmable Wallets (User-Controlled & Developer-Controlled)
*   **AI Models**: OpenAI SDK (GPT-4o + GPT-4o-mini)
*   **Concordium**: Agent Registry / CIS-8004 Agent Card + Verified by Concordium badge (via the hosted MCP server), CCDExplorer testnet links

## ⚙️ Local Development Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Variables
Copy `.env.example` to `.env` and fill in your keys:

```env
# Circle Web3 Services
VITE_CIRCLE_APP_ID="your_circle_app_id"
CIRCLE_API_KEY="your_circle_api_key"
CIRCLE_ENTITY_SECRET="your_entity_secret_ciphertext"
CIRCLE_WALLET_ID="your_treasury_wallet_id"

# AI Agents (both judges are OpenAI now)
OPENAI_API_KEY="your_openai_key"
OPENAI_MODEL_1="gpt-4o"
OPENAI_MODEL_2="gpt-4o-mini"

# Concordium Trusted Agents (testnet) — see the Concordium section below
CONCORDIUM_NETWORK="testnet"
CONCORDIUM_AGENT_CARD_URL="https://<your-backend>/.well-known/agent-card.json"
CONCORDIUM_AGENT_OWNER_ACCOUNT=""
CONCORDIUM_AGENT_BADGE=""
CONCORDIUM_MCP_BASE_URL="https://agent-registry-mcp.concordium.com"
CONCORDIUM_CCDEXPLORER_URL="https://ccdexplorer.io/testnet"
CONCORDIUM_VERIFY_ACCESS_ENABLED="false"
CONCORDIUM_PAYOUT_MODE="circle"
X402_ENABLED="false"
X402_FACILITATOR_URL=""

# Blockchain Configuration
VITE_CONTRACT_ADDRESS="0x0F390DAd222775B52592D68464813D64211b39D8"
VITE_NETWORK_RPC_URL="https://rpc.testnet.arc.network"
DEPLOYER_PRIVATE_KEY="your_deployer_private_key"
```

### 3. Run the Application
The project uses `concurrently` to run both the Vite frontend and Express backend simultaneously.

```bash
npm run dev
```

The frontend will be available at `http://localhost:5173` and the backend API at `http://localhost:3000`.

## 📜 How It Works (End-to-End Flow)

1.  A user connects their wallet via Email authentication.
2.  The user fills out the proposal form and signs a transaction to the Arc Testnet using their Circle wallet.
3.  The `GovMindStorage` smart contract permanently logs the proposal and emits a `ProposalSubmitted` event.
4.  The Node.js backend detects the event on the Arc Testnet.
5.  The backend passes the proposal text to GPT-4o (evaluator) and GPT-4o-mini (risk auditor).
6.  If both AIs return `APPROVE`, the backend records the decision in the Concordium audit trail, then triggers the Circle Developer Wallet to transfer USDC to the user.
7.  The execution result is logged and displayed on the frontend Dashboard.

## 🔒 Security & Sybil Resistance
*   **Gas Cost Barrier**: Proposers must pay real testnet gas to submit. This economic friction makes automated spam attacks expensive.
*   **Agent Consensus**: Relying on a single AI creates a central point of failure. GovMind requires 100% consensus between its two judges (GPT-4o evaluator + GPT-4o-mini auditor) to approve funds.
*   **Trade-off — single provider**: both judges are now OpenAI models behind one `OPENAI_API_KEY`, so a jailbreak that fools GPT-4o is more likely to fool GPT-4o-mini than it was to fool a different provider's model. Mitigations that remain independent of the models: different role prompts + low temperatures, fail-closed JSON parsing (any unparseable verdict = REJECT), and the hard $20 payout cap enforced regardless of AI consensus. The old Anthropic key should be revoked now that it is unused.

## 🧩 Concordium Trusted Agents

GovMind entered the **Concordium Trusted Agents Hackathon** (Encode Club, free 6-week online programme; final submissions **Wed 9 Dec 2026, 23:59 UTC**, judging 10–11 Dec; top 3 projects win 1M CCD each). Programme page: https://www.encodeclub.com/programmes/concordium-trusted-agents-hackathon

The Arc / Circle flow is untouched — Concordium is an additive layer, not a rebuild.

### What is live
*   **Agent Card** — `GET /.well-known/agent-card.json` serves GovMind's A2A-compatible Agent Card (name, skills, services, Concordium badge extension when configured). View it in-app on the **Agent Card** page.
*   **Badge check** — `GET /api/concordium/status` and `GET /api/concordium/badge` verify the badge live against the hosted Agent Registry MCP server (`https://agent-registry-mcp.concordium.com`, no auth). Docs: https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/mcp-service.html
*   **Decision trail** — every verdict + payout outcome is appended to a hash-chained log (`concordium-decisions.json`, readable at `GET /api/concordium/decisions` and on the Agent Card page) for EU AI Act Art. 12 accountability. This is an **off-chain** audit trail, not an on-chain anchor.
*   **Agent Registry (CIS-8004 / ERC-8004)** — the registry itself, the Agent Card format, and the badge convention are documented at https://docs.concordium.com/en/mainnet/technical-reference/agent-registry/index.html and https://docs.concordium.com/en/mainnet/how-to/integrations/agent-registry.html

### What is a stub (do not present as working)
*   **Registration — done.** GovMind is registered in the Agent Registry on testnet as **Agent #2020** (active). Agent ID: `ccd:4221332d34e1694168c2a0c0b3fd0f27/cis-2:JyP9YByj6V5cPwGo5ED18`, short badge `JyP9YByj6V5cPwGo5ED18`. The Agent Card hash is anchored on-chain via `setAgentURI` (re-anchor tx: https://ccdexplorer.io/testnet/transaction/2e1ea90fc208ce8edc7358a13ec53f0f614e52bcd4cc170f548d21cbae92fac0) and the MCP `check-badge` returns `badge_valid: true` (all 15 checks pass). Registration was a manual step for the owner (Concordium wallet + testnet identity, faucet CCD, register at https://agent-registry.concordium.com, then set `CONCORDIUM_AGENT_BADGE` and `CONCORDIUM_AGENT_OWNER_ACCOUNT` in the backend env). Testnet identities are issued **without verification**, so a testnet badge demonstrates the plumbing only — it does not prove a real verified human.
*   **Testnet registry contract addresses are NOT hardcoded.** Mainnet CIS-8004 `<10082, 0>` / CIS-8 `<10081, 0>` are the only officially published addresses. Confirm the testnet values with the MCP `contract_info` tool (network=testnet) before setting `CONCORDIUM_CIS8004_CONTRACT` / `CONCORDIUM_CIS8_CONTRACT`.
*   **x402 payments** — `CONCORDIUM_PAYOUT_MODE=x402` is an opt-in stub. No hosted Concordium x402 facilitator URL is confirmed in official docs, and no testnet PLT settlement asset is verified, so `executeX402Payout()` in `concordium.js` throws and the server falls back to the live Circle/USDC payout. Do not claim an x402 settlement until one is observed on CCDExplorer.
*   **Concordium ID / Verify and Access** — `POST /api/concordium/verify-identity` returns `not_configured` and never blocks a proposal until `CONCORDIUM_VERIFY_ACCESS_ENABLED=true` with a working verifier (hosted testnet verifier: `https://web3id-verifier.testnet.concordium.com/v0/verify`). Full gating needs every user to hold a Concordium wallet/ID — that is the mainnet path to production, documented in the tutorial at https://docs.concordium.com/en/mainnet/tutorials/verify-access/ui-integration.html

### Path to production (mainnet)
1.  Register GovMind in the Agent Registry on mainnet with a real verified identity (passport + liveness via the Concordium Mobile Wallet) so the badge actually proves a verified human stands behind the agent.
2.  Confirm the x402 facilitator + a mainnet PLT stablecoin, then replace the `executeX402Payout()` stub with a real `@x402/concordium` client call and observe a live settlement.
3.  Gate grant submissions on Concordium ID (Verify and Access, e.g. 18+ / verified-human proof) using `@concordium/verification-web-ui` + the hosted verifier.
4.  Anchor the decision trail on-chain (Concordium smart contract or CIS-8004 metadata) instead of the off-chain hash-chained log.
5.  Deploy the backend with `OPENAI_MODEL_1` / `OPENAI_MODEL_2` set and the Anthropic key revoked; keep `MAX_PAYOUT_USDC` as an independent cap.

### Hackathon submission checklist
*   [x] Description of what was built + which Concordium components it uses (Agent Registry / badge, MCP badge check, decision trail; x402 + ID gating as documented stubs)
*   [x] Public repo: this repo, `concordium-trusted-agents` branch merged (PR #1, merged 2026-12-08)
*   [x] Demo video ≤ 3 minutes (end-to-end: submit proposal → dual OpenAI verdicts → payout → Agent Card + decision trail) — 1:41, shows live proposal #24 approved and paid ($15 USDC, Circle receipt TxID df4a275e-7bfa-5957-808c-14bba67e7aef)
*   [x] CCDExplorer link showing the agent — Agent #2020, registered on testnet: https://ccdexplorer.io/testnet/transaction/2e1ea90fc208ce8edc7358a13ec53f0f614e52bcd4cc170f548d21cbae92fac0 (re-anchor tx, CIS-8004 setAgentURI, badge_valid true)
*   [x] Path to production (see above)
