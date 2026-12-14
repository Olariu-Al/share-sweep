# Records docs/terminal.mp4 from live 1Claw calls: vhs docs/demo.tape
# Setup seeds a dummy note with two shares (scripts/seed.ts); the sweep then revokes the risky one.
Output docs/terminal.mp4
Set Shell bash
Set FontSize 18
Set Width 1280
Set Height 720
Set Padding 20
Set TypingSpeed 25ms
Set Theme "Catppuccin Mocha"

Hide
Type `export PS1='> ' && alias share-sweep="node $PWD/src/share-sweep.ts" && set -a && . ./.env && set +a && node scripts/seed.ts >/dev/null && clear` Enter
Wait@40s
Show

Type "# share-sweep: audit the outbound shares of a 1Claw vault, without reading any secret" Enter
Type "share-sweep" Enter
Wait@20s
Sleep 4s
Type "# the link share lives 30 days: flagged. CI gets exit 1" Enter
Type `share-sweep --ci > /dev/null; echo "exit code: $?"` Enter
Wait@20s
Sleep 3s
Type "clear" Enter
Type "# revoke what is flagged, limited to our own path prefix" Enter
Type "share-sweep --revoke --yes --path-prefix share-sweep/" Enter
Wait@20s
Sleep 3s
Type "# re-run: only the sane share is left" Enter
Type `share-sweep --ci; echo "exit code: $?"` Enter
Wait@20s
Sleep 4s
