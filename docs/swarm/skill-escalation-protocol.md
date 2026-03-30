# Swarm Skill Escalation Protocol

This document defines what happens when an agent encounters a task that exceeds its current skill set. It is the safety net that prevents under-skilled work.

---

## Escalation Levels

### Level 0 — Skill is assigned and sufficient

The agent has the skill. No escalation needed. Proceed.

### Level 1 — Skill is in taxonomy but not assigned to this agent

**Detection**: Agent encounters task requiring SKL-xxx, checks its skill list, doesn't have it.

**Action**:
1. Check if SKL-xxx is in `docs/swarm/skill-taxonomy.md`
2. If YES and tier is LEARNABLE: acquire it (research, read code, study)
3. If YES and tier is SPECIALIST: post `SKILL-GAP` to blackboard, request from another team
4. If another team has it: master routes task to that team OR pairs via SendMessage
5. If no team has it: master spawns a sub-specialist agent with that skill
6. Log acquisition in `skill-activation-report-[slug].md`

### Level 2 — Skill is NOT in taxonomy

**Detection**: Agent needs capability not listed in taxonomy.

**Action**:
1. Post `SKILL-DISCOVERY: "[description of needed capability]"` to blackboard
2. Propose a new SKL-xxx entry with: ID, name, tier, domain, description
3. Master evaluates: is this a real gap or can existing skills cover it?
4. If real gap: add to taxonomy, assign to relevant teams
5. If covered: redirect agent to the covering skill
6. Log discovery in `skill-activation-report-[slug].md`

### Level 3 — Skill gap blocks critical work

**Detection**: A CRITICAL remediation item requires a skill that no agent has and no sub-specialist can provide.

**Action**:
1. Post `SKILL-BLOCKER: [REM-xxx] blocked by missing skill [description]` to blackboard
2. Move item to dead letter queue with `reason: skill_gap`
3. Master attempts:
   a. Spawn a dedicated research agent to build the skill from code/docs analysis
   b. If research agent succeeds: proceed with acquired knowledge
   c. If research agent fails: escalate to user with clear description of what skill is missing
4. Log in replay-log and skill-activation-report

---

## Skill Gap Detection Methods

### Method A — Pre-assignment check (before work starts)

```text
For each REM item assigned to team:
  IF REM.required_skills exists:
    missing = REM.required_skills - team.assigned_skills
    IF missing is not empty:
      → Escalate per Level 1 or Level 2
```

### Method B — Runtime detection (during work)

Agent recognizes it lacks understanding while working. Triggers:
- Agent reads code it doesn't understand (unfamiliar framework/pattern)
- Agent's fix attempt fails health check repeatedly (may indicate wrong approach)
- Agent encounters domain-specific conventions it can't interpret
- Agent finds a file type or config format it hasn't seen before

**Protocol**: Agent MUST stop and escalate rather than guess. Post to blackboard:
```text
SKILL-GAP-RUNTIME: [agent-name] working on [REM-xxx]
  Cannot proceed because: [specific description]
  Files involved: [paths]
  Attempted approaches: [what was tried]
  Skill needed: [best guess at SKL-xxx or new skill description]
```

### Method C — Post-validation detection (after work completes)

Shadow validator or red team finds that an implementation is incorrect due to domain misunderstanding. This retroactively identifies a skill gap.

**Protocol**:
1. Flag the implementation as `needs_rework`
2. Identify the missing skill
3. Re-assign to an agent WITH that skill
4. Log the gap for meta-optimization

---

## Skill Acquisition Methods

### For LEARNABLE skills

1. **Code study**: Read existing code in the repo that demonstrates the pattern
2. **Documentation**: Read docs, comments, README files in relevant packages
3. **Test analysis**: Read existing tests to understand expected behavior
4. **Pattern matching**: Find similar patterns in other parts of the codebase
5. **MCP tools**: Use TypeScript LSP for type understanding, GitHub for history

### For SPECIALIST skills (when no specialist agent available)

1. **Deep code reading**: Spend extra context on understanding the domain code
2. **Cross-reference**: Check how the code interacts with known patterns
3. **Conservative approach**: If unsure, implement the safest/simplest version and flag for review
4. **Sub-agent**: Spawn a focused sub-agent with a narrow, well-defined task

### For skills NOT in taxonomy

1. **Research agent**: Spawn a dedicated agent to research the capability
2. **Blackboard consultation**: Post to blackboard, see if any running agent has experience
3. **Incremental approach**: Build understanding step by step, post learnings as you go

---

## Escalation Tracking

All escalations are tracked in `docs/swarm/skill-activation-report-[slug].md`:

```markdown
## Skill Escalations
| Time | Agent | Skill Needed | Level | Resolution | Outcome |
| ---- | ----- | ------------ | ----- | ---------- | ------- |
```

## Anti-Patterns

**Do NOT**:
- Guess when you lack the skill — escalate instead
- Suppress type errors or test failures because you don't understand the domain
- Copy code patterns without understanding why they exist
- Implement a weaker version without flagging the skill gap
- Ignore skill recommendations from audit phase

**DO**:
- Escalate early — a clean escalation is better than a broken implementation
- Post specific descriptions of what you need — "I need WebGPU shader knowledge to fix the skin subsurface scattering" not "I need rendering skills"
- Use available MCP tools before escalating — the answer might be in TypeScript LSP or existing code
- Record every escalation — this data improves future team allocation
