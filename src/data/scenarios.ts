export interface Scenario {
  id: string
  skillDomain: string
  difficulty: 'EASY' | 'MEDIUM' | 'HARD'
  title: string
  scenario: string
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'cross_001',
    skillDomain: 'CROSS_TEAM_INFLUENCE',
    difficulty: 'MEDIUM',
    title: 'The breaking API change',
    scenario: `Your team owns Service A, used by 4 other teams. Team B is about to ship a change to a shared library that will silently corrupt data in your service. You spotted this in code review. Team B's lead outranks you and disagrees with your read of the impact. Their deadline is tomorrow. Walk me through exactly how you handle this — what you say, to whom, and in what order.`
  },
  {
    id: 'cross_002',
    skillDomain: 'CROSS_TEAM_INFLUENCE',
    difficulty: 'HARD',
    title: 'No one owns the problem',
    scenario: `A production incident has been going for 2 hours. The on-call rotation says it's Team B's service, but Team B says the root cause is in Team C's infrastructure. Team C is unresponsive. Customers are affected. You are not the on-call owner for any of these services. What do you do?`
  },
  {
    id: 'ambig_001',
    skillDomain: 'AMBIGUITY_NAVIGATION',
    difficulty: 'MEDIUM',
    title: 'The PM just quit',
    scenario: `Your PM quit yesterday mid-sprint. No replacement for 3 weeks. You have a team of 4 engineers, active commitments to 2 other teams, and a public launch in 6 weeks that leadership is tracking. How do you handle the next 3 weeks?`
  },
  {
    id: 'ambig_002',
    skillDomain: 'AMBIGUITY_NAVIGATION',
    difficulty: 'HARD',
    title: 'Conflicting priorities',
    scenario: `Your EM tells you Monday: "Make reliability your top priority." Your PM tells you Tuesday: "We need to ship the new feature by Friday — reliability work can wait." You have 3 engineers. Friday is in 4 days. What do you do?`
  },
  {
    id: 'stake_001',
    skillDomain: 'STAKEHOLDER_ALIGNMENT',
    difficulty: 'MEDIUM',
    title: 'The slipping deadline',
    scenario: `You're 2 weeks from a deadline you committed to 6 weeks ago. You've just realised you need 4 more weeks to do it properly, or you can ship something broken in 2 weeks. Leadership is tracking this milestone. How and when do you communicate this, and what do you propose?`
  },
  {
    id: 'mentor_001',
    skillDomain: 'MENTORING',
    difficulty: 'EASY',
    title: 'The struggling junior',
    scenario: `A junior engineer on your team (SDE1, 6 months in) consistently ships code that needs 3-4 rounds of review before it's mergeable. The feedback isn't getting through. They're not incompetent — they're trying. How do you approach this?`
  },
  {
    id: 'mentor_002',
    skillDomain: 'MENTORING',
    difficulty: 'MEDIUM',
    title: 'Invisible growth',
    scenario: `A mid-level engineer on your team is technically solid but never speaks up in design discussions, never pushes back, and constantly undersells their work in performance reviews. They are significantly underleveled for their actual skills. What do you do?`
  },
  {
    id: 'failure_001',
    skillDomain: 'FAILURE_OWNERSHIP',
    difficulty: 'MEDIUM',
    title: 'Your outage',
    scenario: `You shipped a change on Friday that caused a 45-minute outage for 30% of users on Saturday. The bug was in code you owned and reviewed yourself. It's now Monday. Walk me through everything you do — in order — from when you learn about it until the situation is fully closed.`
  },
  {
    id: 'sysdesign_001',
    skillDomain: 'SYSTEM_DESIGN',
    difficulty: 'MEDIUM',
    title: 'Design a rate limiter',
    scenario: `Your team's public API is getting hammered by a small number of abusive clients — 5% of clients are generating 80% of traffic. You need to add rate limiting. Walk me through how you'd design this. What are the trade-offs? What would you ship first vs later?`
  },
  {
    id: 'codereview_001',
    skillDomain: 'CODE_REVIEW_LEADERSHIP',
    difficulty: 'EASY',
    title: 'The clever but unreadable PR',
    scenario: `A senior engineer on your team submits a PR with a clever solution that is genuinely hard to understand. It works correctly. The code is dense and relies on non-obvious language features. Three junior engineers will need to maintain this code. How do you handle this code review?`
  }
]

export function getNextScenario(gapScores: any[], completedIds: string[]): Scenario {
  const sorted = [...gapScores]
    .filter(g => g.status === 'OPEN')
    .sort((a, b) => a.score - b.score)

  for (const gap of sorted) {
    const candidate = SCENARIOS.find(
      s => s.skillDomain === gap.skill_domain && !completedIds.includes(s.id)
    )
    if (candidate) return candidate
  }

  return SCENARIOS.find(s => !completedIds.includes(s.id)) ?? SCENARIOS[0]
}
