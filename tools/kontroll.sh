#!/bin/sh
# What must never reach the repository: secrets, env files, a private e-mail address, a named child.
#   tools/kontroll.sh            checks the tracked files of HEAD
#   tools/kontroll.sh A..B       also checks the authors of the commits in the range
# Runs before every push (.githooks/pre-push, turned on with `git config core.hooksPath .githooks`)
# and on every push and pull request on GitHub (.github/workflows/kontroll.yml).
cd "$(dirname "$0")/.." || exit 1
BAD='dotter|kerstins|Kerstin (may|ändrar|att)|för Kerstin|@gmail\.|@hotmail\.|@outlook\.|@icloud\.'
KEYS='sk-[A-Za-z0-9_-]{20,}|sk_[a-f0-9]{30,}|MLY\|[0-9]+\|[a-f0-9]{10,}|sb_secret_|service_role|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xi-api-key["'"'"' :=]+[A-Za-z0-9]{20,}|ELEVENLABS_API_KEY *= *[A-Za-z0-9_]{12,}|eyJhbGciOi[A-Za-z0-9_.-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY'
fail=0
if git grep -I -n -i -E "$BAD" HEAD -- . ':!web/public/assets/city/*.json' ':!tools/kontroll.sh' | cut -c1-160 | grep .; then echo "STOPP: personuppgifter i filerna"; fail=1; fi
if git grep -I -n -E "$KEYS" HEAD -- . ':!tools/kontroll.sh' | cut -c1-120 | grep .; then echo "STOPP: något som ser ut som en nyckel"; fail=1; fi
if git ls-tree -r --name-only HEAD | grep -E '(^|/)\.env' | grep -v '\.env\.example$' | grep .; then echo "STOPP: env-fil i trädet"; fail=1; fi
if [ -n "$1" ]; then
  if git log --format='%h %ae%n%h %ce' "$1" | grep -v -E 'noreply' | sort -u | grep .; then
    echo "STOPP: commits med en adress som inte är en noreply-adress (git config user.email <id>+<namn>@users.noreply.github.com)"; fail=1; fi
fi
[ $fail = 0 ] && echo "kontrollen gick igenom: inga personuppgifter, nycklar, env-filer eller privata adresser"
exit $fail
