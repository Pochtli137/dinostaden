#!/bin/zsh
# Publishes master's files to the public repository as one snapshot commit: the files, not the
# history (the history has the owner's e-mail address as author and older texts that name a child).
#   tools/publicera.sh            checks, commits master's tree on the local branch `publik`, pushes it to publik/main
#   DRY=1 tools/publicera.sh      only the checks
# The remote `publik` is the public repository; `origin` is the private one with the full history.
# Never push master to `publik`.
set -e
cd "$(dirname "$0")/.."
[[ -z "$(git status --porcelain)" ]] || { echo "arbetsträdet är inte rent"; exit 1; }
# 1. nothing private in the files that go out
BAD='dotter|kerstins|Kerstin (may|ändrar|att)|för Kerstin|@gmail\.|dahlroth@'
KEYS='sk-[A-Za-z0-9_-]{20,}|sk_[a-f0-9]{30,}|MLY\|[0-9]+\|[a-f0-9]{10,}|sb_secret_|service_role|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xi-api-key["'"'"' :=]+[A-Za-z0-9]{20,}|ELEVENLABS_API_KEY *= *[A-Za-z0-9_]{12,}|eyJhbGciOi[A-Za-z0-9_.-]{30,}'
if git grep -I -n -i -E "$BAD" master -- . ':!web/public/assets/city/*.json' ':!tools/publicera.sh' | cut -c1-160 | grep .; then echo "STOPP: personuppgifter i filerna"; exit 1; fi
if git grep -I -n -E "$KEYS" master -- . ':!tools/publicera.sh' | cut -c1-120 | grep .; then echo "STOPP: något som ser ut som en nyckel"; exit 1; fi
if git ls-tree -r --name-only master | grep -E '(^|/)\.env' | grep -v '\.env\.example$' | grep .; then echo "STOPP: env-fil i trädet"; exit 1; fi
echo "kontrollerna gick igenom: inga personuppgifter, nycklar eller env-filer i masters filer"
[[ -n "$DRY" ]] && exit 0
# 2. one snapshot commit on `publik`, with GitHub's no-reply address as author
WHO="${PUBLIK_NAMN:?sätt PUBLIK_NAMN}"; MAIL="${PUBLIK_MEJL:?sätt PUBLIK_MEJL (GitHubs noreply-adress)}"
TREE=$(git rev-parse 'master^{tree}')
PARENT=(); git rev-parse -q --verify publik >/dev/null && PARENT=(-p publik)
if [[ -n "$PARENT" && "$(git rev-parse 'publik^{tree}')" == "$TREE" ]]; then echo "inget nytt att publicera"; exit 0; fi
C=$(GIT_AUTHOR_NAME="$WHO" GIT_AUTHOR_EMAIL="$MAIL" GIT_COMMITTER_NAME="$WHO" GIT_COMMITTER_EMAIL="$MAIL" git commit-tree "$TREE" $PARENT -m "Dinostaden $(date +%Y-%m-%d)")
git update-ref refs/heads/publik "$C"
git push publik publik:main
