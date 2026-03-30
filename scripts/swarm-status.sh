#!/usr/bin/env bash
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
#  Swarm Mission Control — CLI Status Dashboard
#  Usage: ./scripts/swarm-status.sh [project-slug]
# ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

set -euo pipefail

# ── Colors ──────────────────────────────────────────────────
C_RESET="\033[0m"
C_BOLD="\033[1m"
C_DIM="\033[2m"
C_CYAN="\033[36m"
C_INDIGO="\033[34m"
C_PURPLE="\033[35m"
C_GREEN="\033[32m"
C_RED="\033[31m"
C_BRED="\033[1;31m"
C_ORANGE="\033[91m"
C_AMBER="\033[33m"
C_GRAY="\033[90m"
C_WHITE="\033[97m"
C_BG_RED="\033[41m"
C_BG_GREEN="\033[42m"
C_BG_AMBER="\033[43m"
C_BG_CYAN="\033[46m"
C_BLUE="\033[94m"

# ── Config ──────────────────────────────────────────────────
SWARM_DIR="docs/swarm"
SLUG="${1:-}"

if [ -z "$SLUG" ]; then
  CONFIG_FILE=$(ls "$SWARM_DIR"/swarm-config-*.json 2>/dev/null | head -1 || true)
  if [ -z "$CONFIG_FILE" ]; then
    echo -e "${C_DIM}No swarm config found. Run master_swarm.md first.${C_RESET}"
    exit 1
  fi
  SLUG=$(echo "$CONFIG_FILE" | sed 's/.*swarm-config-//' | sed 's/.json//')
else
  CONFIG_FILE="$SWARM_DIR/swarm-config-${SLUG}.json"
  if [ ! -f "$CONFIG_FILE" ]; then
    echo -e "${C_RED}Config not found: $CONFIG_FILE${C_RESET}"
    exit 1
  fi
fi

if ! command -v jq &>/dev/null; then
  echo -e "${C_RED}jq required. Install: brew install jq${C_RESET}"
  exit 1
fi

# ── Read config ─────────────────────────────────────────────
PROJECT=$(jq -r '.projectSlug' "$CONFIG_FILE")
ITERATION=$(jq -r '.loop.iteration' "$CONFIG_FILE")
MAX_ITER=$(jq -r '.loop.maxIterations' "$CONFIG_FILE")
STATUS=$(jq -r '.loop.status' "$CONFIG_FILE")
PHASE=$(jq -r '.loop.phase' "$CONFIG_FILE")
AUDIT_MODE=$(jq -r '.loop.auditMode' "$CONFIG_FILE")
FITNESS=$(jq -r '.fitness.current' "$CONFIG_FILE")
HEALTH=$(jq -r '.health.current.score' "$CONFIG_FILE")

# ── Fitness bar ─────────────────────────────────────────────
fitness_bar() {
  local val=$1
  local max=100
  local width=20
  local filled=$((val * width / max))
  local empty=$((width - filled))
  local color="$C_RED"
  if [ "$val" -ge 75 ]; then color="$C_GREEN"
  elif [ "$val" -ge 50 ]; then color="$C_AMBER"
  fi
  printf "${color}"
  for ((i=0; i<filled; i++)); do printf "█"; done
  printf "${C_GRAY}"
  for ((i=0; i<empty; i++)); do printf "░"; done
  printf "${C_RESET} ${C_BOLD}%d${C_RESET}/100" "$val"
}

# ── Health bar ──────────────────────────────────────────────
health_bar() {
  local checks=("typecheck" "tests" "smoke" "build" "boundaries" "secrets" "schemas")
  local labels=("types" "tests" "smoke" "build" "bounds" "secrets" "schema")
  for i in "${!checks[@]}"; do
    local val=$(jq -r ".health.current.${checks[$i]}" "$CONFIG_FILE")
    if [ "$val" = "true" ]; then
      printf "${C_GREEN}[✔ ${labels[$i]}]${C_RESET} "
    else
      printf "${C_RED}[✖ ${labels[$i]}]${C_RESET} "
    fi
  done
  printf " ${C_BOLD}${HEALTH}/7${C_RESET}"
}

# ── Status color ────────────────────────────────────────────
status_color() {
  case "$1" in
    "initialized") echo -n "${C_GRAY}" ;;
    "executing"|"active") echo -n "${C_CYAN}" ;;
    "completed") echo -n "${C_GREEN}" ;;
    "force-exit"|"failed") echo -n "${C_RED}" ;;
    *) echo -n "${C_WHITE}" ;;
  esac
}

# ── Mode banner ─────────────────────────────────────────────
echo ""
echo -e "${C_DIM}┌─────────────────────────────────────────────────────────────────┐${C_RESET}"
echo -e "${C_DIM}│${C_RESET}  ${C_BOLD}${C_CYAN}◈ SWARM MISSION CONTROL${C_RESET}                                         ${C_DIM}│${C_RESET}"
echo -e "${C_DIM}│${C_RESET}  Project: ${C_BOLD}${PROJECT}${C_RESET}  │  Iter: ${C_BOLD}${ITERATION}/${MAX_ITER}${C_RESET}  │  $(status_color "$STATUS")${C_BOLD}${STATUS}${C_RESET}  │  Phase: ${C_BOLD}${PHASE}${C_RESET}"
echo -e "${C_DIM}│${C_RESET}  ${C_CYAN}◉${C_RESET} Orchestration  ${C_CYAN}◉${C_RESET} OpenClaw  ${C_CYAN}◉${C_RESET} Tracing  ${C_CYAN}◉${C_RESET} Health Gates  ${C_CYAN}◉${C_RESET} Skills   ${C_DIM}│${C_RESET}"
echo -e "${C_DIM}└─────────────────────────────────────────────────────────────────┘${C_RESET}"
echo ""

# ── Fitness + Health ────────────────────────────────────────
echo -e "  ${C_DIM}Fitness:${C_RESET}  $(fitness_bar "$FITNESS")"
echo -e "  ${C_DIM}Health:${C_RESET}   $(health_bar)"
echo ""

# ── Agents ──────────────────────────────────────────────────
TOTAL_AGENTS=$(jq '.agents | length' "$CONFIG_FILE")
ACTIVE=$(jq '[.agents[] | select(.status == "in-progress")] | length' "$CONFIG_FILE")
COMPLETED_A=$(jq '[.agents[] | select(.status == "completed")] | length' "$CONFIG_FILE")
IDLE=$(jq '[.agents[] | select(.status == "idle")] | length' "$CONFIG_FILE")
STUCK=$(jq '[.agents[] | select(.stoppedUnexpectedly == true)] | length' "$CONFIG_FILE")

echo -e "${C_BOLD}━━━ AGENTS ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
echo -e "  Total: ${C_BOLD}${TOTAL_AGENTS}${C_RESET}  │  ${C_CYAN}◉ Active: ${ACTIVE}${C_RESET}  │  ${C_GREEN}✔ Done: ${COMPLETED_A}${C_RESET}  │  ${C_GRAY}○ Idle: ${IDLE}${C_RESET}  │  ${C_RED}⊗ Stuck: ${STUCK}${C_RESET}"

if [ "$ACTIVE" -gt 0 ]; then
  echo ""
  jq -r '.agents[] | select(.status == "in-progress") | "  \u001b[36m◉\u001b[0m [\(.domain)] \(.name) → \(.currentTask // "working...")"' "$CONFIG_FILE"
fi

if [ "$STUCK" -gt 0 ]; then
  echo ""
  jq -r '.agents[] | select(.stoppedUnexpectedly == true) | "  \u001b[1;31m⊗\u001b[0m [\(.domain)] \(.name) — STUCK"' "$CONFIG_FILE"
fi
echo ""

# ── Tasks ───────────────────────────────────────────────────
TOTAL_TASKS=$(jq '.tasks | length' "$CONFIG_FILE")
DONE_T=$(jq '[.tasks[] | select(.status == "completed")] | length' "$CONFIG_FILE")
PROG_T=$(jq '[.tasks[] | select(.status == "in-progress")] | length' "$CONFIG_FILE")
PEND_T=$(jq '[.tasks[] | select(.status == "pending")] | length' "$CONFIG_FILE")
BLOCK_T=$(jq '[.tasks[] | select(.status == "blocked")] | length' "$CONFIG_FILE")

echo -e "${C_BOLD}━━━ TASKS ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
echo -e "  Total: ${C_BOLD}${TOTAL_TASKS}${C_RESET}  │  ${C_GREEN}✔ ${DONE_T}${C_RESET}  │  ${C_CYAN}◉ ${PROG_T}${C_RESET}  │  ${C_GRAY}○ ${PEND_T}${C_RESET}  │  ${C_RED}⊘ ${BLOCK_T}${C_RESET}"

CRIT_PENDING=$(jq '[.tasks[] | select(.status != "completed" and .severity == "CRITICAL")] | length' "$CONFIG_FILE")
if [ "$CRIT_PENDING" -gt 0 ]; then
  echo ""
  echo -e "  ${C_BRED}● CRITICAL unresolved:${C_RESET}"
  jq -r '.tasks[] | select(.status != "completed" and .severity == "CRITICAL") | "    \u001b[1;31m●\u001b[0m [\(.id)] \(.title) — \(.status)"' "$CONFIG_FILE"
fi
echo ""

# ── Locked Files ────────────────────────────────────────────
LOCKS=$(jq '[.lockedFiles[] | select(.released == false)] | length' "$CONFIG_FILE")
if [ "$LOCKS" -gt 0 ]; then
  echo -e "${C_BOLD}━━━ FILE LOCKS ($LOCKS active) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
  jq -r '.lockedFiles[] | select(.released == false) | "  \u001b[31m🔒\u001b[0m \(.filePath) ← \(.lockedBy)"' "$CONFIG_FILE"
  echo ""
fi

# ── Escalations ─────────────────────────────────────────────
ESC=$(jq '[.escalations[] | select(.status == "pending")] | length' "$CONFIG_FILE")
if [ "$ESC" -gt 0 ]; then
  echo -e "${C_BOLD}${C_ORANGE}━━━ ◆ ESCALATIONS ($ESC pending) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
  jq -r '.escalations[] | select(.status == "pending") | "  \u001b[91m◆\u001b[0m [\(.id)] \(.description)"' "$CONFIG_FILE"
  echo ""
fi

# ── Dead Letter Queue ───────────────────────────────────────
DLQ=$(jq '.deadLetterQueue | length' "$CONFIG_FILE")
if [ "$DLQ" -gt 0 ]; then
  echo -e "${C_BOLD}${C_RED}━━━ ☠ DEAD LETTER QUEUE ($DLQ) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
  jq -r '.deadLetterQueue[] | "  \u001b[31m☠\u001b[0m [\(.id)] \(.reason)"' "$CONFIG_FILE"
  echo ""
fi

# ── Graduated + Skills ──────────────────────────────────────
GRAD=$(jq '.graduatedItems | length' "$CONFIG_FILE")
SKL_A=$(jq -r '.skillCoverage.assigned' "$CONFIG_FILE")
SKL_T=$(jq -r '.skillCoverage.total' "$CONFIG_FILE")
SKL_G=$(jq '.skillCoverage.gaps | length' "$CONFIG_FILE")

echo -e "${C_BOLD}━━━ COVERAGE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
echo -e "  ${C_GREEN}◈ Graduated:${C_RESET} ${GRAD} items protected"
if [ "$SKL_G" -gt 0 ]; then
  echo -e "  ${C_AMBER}● Skills:${C_RESET} ${SKL_A}/${SKL_T} assigned │ ${C_RED}${SKL_G} gaps${C_RESET}"
  jq -r '.skillCoverage.gaps[]' "$CONFIG_FILE" | while read -r gap; do
    echo -e "    ${C_RED}○${C_RESET} $gap"
  done
else
  echo -e "  ${C_GREEN}● Skills:${C_RESET} ${SKL_A}/${SKL_T} assigned │ ${C_GREEN}0 gaps${C_RESET}"
fi
echo ""

# ── Checkpoints ─────────────────────────────────────────────
CKPT=$(jq '.checkpoints | length' "$CONFIG_FILE")
if [ "$CKPT" -gt 0 ]; then
  echo -e "${C_BOLD}━━━ CHECKPOINTS ($CKPT) ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
  jq -r '.checkpoints[-1] | "  Latest: wave \(.wave) → \u001b[36m\(.tag)\u001b[0m │ health \(.healthScore)/7"' "$CONFIG_FILE"
  echo ""
fi

# ── Closure Gate ────────────────────────────────────────────
echo -e "${C_BOLD}━━━ CLOSURE GATE ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"

# Two-column layout
GATE_ITEMS=$(jq -r '.loop.closureGate | to_entries[] | "\(.key)=\(.value)"' "$CONFIG_FILE")
COL1=()
COL2=()
IDX=0
while IFS= read -r item; do
  KEY=$(echo "$item" | cut -d= -f1)
  VAL=$(echo "$item" | cut -d= -f2)
  if [ "$VAL" = "true" ]; then
    FORMATTED="  ${C_GREEN}[✔]${C_RESET} $KEY"
  else
    FORMATTED="  ${C_GRAY}[○]${C_RESET} $KEY"
  fi
  if [ $((IDX % 2)) -eq 0 ]; then
    COL1+=("$FORMATTED")
  else
    COL2+=("$FORMATTED")
  fi
  IDX=$((IDX + 1))
done <<< "$GATE_ITEMS"

for i in "${!COL1[@]}"; do
  printf "%-45b %b\n" "${COL1[$i]}" "${COL2[$i]:-}"
done

echo ""
echo -e "${C_DIM}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${C_RESET}"
echo -e "${C_DIM}  Config: $CONFIG_FILE${C_RESET}"
echo -e "${C_DIM}  Updated: $(jq -r '.lastUpdated' "$CONFIG_FILE")${C_RESET}"
echo ""
