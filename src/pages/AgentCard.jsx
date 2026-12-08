import { useEffect, useState } from 'react'
import { getAgentCard, getConcordiumStatus, getConcordiumDecisions } from '../services/concordiumService'

// Agent Card + Verified by Concordium badge view (Concordium Trusted Agents
// Hackathon). Shows what is LIVE (the served Agent Card, the MCP badge
// check) and what is still a stub (registration, x402, ID gating) so the
// demo never over-claims. See README "Concordium Trusted Agents".
export function AgentCard({ onNavigate }) {
  const [card, setCard] = useState(null)
  const [status, setStatus] = useState(null)
  const [decisions, setDecisions] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [cardData, statusData, decisionData] = await Promise.all([
          getAgentCard(),
          getConcordiumStatus(),
          getConcordiumDecisions().catch(() => []),
        ])
        if (cancelled) return
        setCard(cardData)
        setStatus(statusData)
        setDecisions(Array.isArray(decisionData) ? decisionData : [])
      } catch (err) {
        if (!cancelled) setError(err.message)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const badge = status?.badge || {}
  const badgeLabel = !badge.configured
    ? 'Not yet registered — see the README Concordium steps to register GovMind in the Agent Registry.'
    : badge.status === 'verified'
      ? 'Verified by Concordium (badge check passed against the hosted Agent Registry MCP server).'
      : `Badge configured, live check: ${badge.status}.`

  return (
    <div className="grid gap-6">
      <section className="ai-panel rounded-2xl p-5 sm:p-7">
        <p className="ai-kicker text-violet-300">Concordium Trusted Agents</p>
        <h1 className="mt-4 text-3xl font-semibold text-white md:text-4xl">Agent Card</h1>
        <p className="mt-3 text-slate-300">
          GovMind&apos;s A2A-compatible Agent Card, served at <code>/.well-known/agent-card.json</code>.
          Registering this exact card in the Concordium Agent Registry (ERC-8004 / CIS-8004) is what
          mints GovMind&apos;s on-chain agent identity.
        </p>
        {error && <p className="mt-4 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-200">{error}</p>}
        <div className="ai-card mt-6 rounded-xl p-4">
          <p className="text-sm font-semibold text-cyan-200">Verified by Concordium badge</p>
          <p className="mt-2 text-sm leading-6 text-slate-300">{badgeLabel}</p>
          {status?.badge?.configured && (
            <p className="mt-2 break-all font-mono text-xs text-slate-400">
              Badge: {status.badge.detail?.data?.token_address ?? ''} · {status.badge.status}
            </p>
          )}
          <p className="mt-2 text-xs text-slate-400">
            Network: {status?.network ?? 'testnet'} · Explorer:{' '}
            <a className="text-cyan-300 underline" href={status?.ccdexplorerUrl || 'https://ccdexplorer.io/testnet'} target="_blank" rel="noopener noreferrer">
              CCDExplorer testnet
            </a>
          </p>
        </div>
      </section>

      {card && (
        <section className="ai-panel rounded-2xl p-5 sm:p-7">
          <h2 className="text-xl font-bold text-white">What GovMind does</h2>
          <p className="mt-3 text-sm leading-6 text-slate-300">{card.description}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {card.skills?.map((skill) => (
              <div key={skill.id} className="ai-card rounded-xl p-4">
                <p className="text-sm font-semibold text-white">{skill.name}</p>
                <p className="mt-2 text-xs leading-5 text-slate-400">{skill.description}</p>
              </div>
            ))}
          </div>
          <details className="mt-5">
            <summary className="cursor-pointer text-sm text-cyan-300">Raw Agent Card JSON</summary>
            <pre className="mt-3 overflow-auto rounded-xl bg-black/40 p-4 text-xs text-slate-300">{JSON.stringify(card, null, 2)}</pre>
          </details>
        </section>
      )}

      <section className="ai-panel rounded-2xl p-5 sm:p-7">
        <h2 className="text-xl font-bold text-white">Decision trail (EU AI Act Art. 12 accountability)</h2>
        <p className="mt-3 text-sm leading-6 text-slate-300">
          Every grant evaluation is appended to a hash-chained log with both AI verdicts and the payout
          outcome. This is an off-chain audit trail kept by GovMind — it is not an on-chain anchor.
        </p>
        {decisions.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">No decisions recorded yet. Submit a proposal and the trail appears here.</p>
        ) : (
          <div className="mt-4 grid gap-3">
            {decisions.slice(-10).reverse().map((entry) => (
              <div key={entry.id} className="ai-card rounded-xl p-4 text-sm">
                <p className="font-semibold text-white">Proposal #{entry.proposalId} — {entry.status}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {entry.timestamp} · Agent 1 ({entry.agent1?.model}): {entry.agent1?.decision} · Agent 2 ({entry.agent2?.model}): {entry.agent2?.decision}
                </p>
                <p className="mt-1 break-all font-mono text-xs text-slate-500">hash: {entry.hash?.slice(0, 24)}…</p>
              </div>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => onNavigate && onNavigate('submit')}
          className="ai-primary-button mt-6 rounded-full px-5 py-3 text-sm font-semibold transition hover:brightness-110"
        >
          Submit a proposal
        </button>
      </section>
    </div>
  )
}
