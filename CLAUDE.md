# Void Deck

Singapore card games in the browser, drawn as an HDB void deck: Taiti, Asshole Taiti, Floating Bridge, Contract Bridge, Cheat and Ban Luck.
Friends join by link, or you play computer players or pass one phone around.

## Task when this is handed over
Host it on GitHub Pages under the owner's account.
1. Use a public repository named `void-deck`. If this session cannot create repositories, ask the owner to create an empty one.
2. Commit the contents of this folder to `main`, with `index.html` at the top level.
3. In Settings > Pages, choose "Deploy from a branch", `main`, `/ (root)`. Ask the owner to do it if this session cannot.
4. Open the live page, start an online table and join it from a second device. Online play has not been tried over the real internet yet.

## Files
- `index.html`: built file that Pages serves. Do not edit it by hand.
- `src/`: `index.html` (markup, styles, scene), `engine.js` (rules and computer players, no DOM), `art.js` (characters), `app.js` (screens and live play), `net.js` (PeerJS connection).
- `build.py`: joins `src/` into `index.html`. Run it after every change.
- `test/engine.test.js`: rules tests. Run `node test/engine.test.js`.

## How online play works
- The host's browser holds the game and runs the rules. Friends connect to it by a 6-character code or a `#join-CODE` link.
- Each hand, and each move sent to the host, is encrypted to its reader, because presence is passed to everyone at the table.
- `net.js` uses PeerJS 1.5.5 and its free server. If networks block it, Firebase Realtime Database is the likely replacement.

## Choices to keep
- Keep the HDB void deck theme.
- Cheat: a claim is the same rank as the last one, one up or one down (ace joins king and two). A fresh pile starts at any rank, which is still to be confirmed with the owner. Counting up is a house rule switch.
- Asshole Taiti ranks are King, Queen, Neutral, Jack, Asshole. Nobody has a rank in the first round.
- Taiti and Asshole Taiti: the holder of the 3 of diamonds starts every round (after the swap) and must include it.
- Taiti deals: cards that do not divide evenly go one each to the holders of the 3 of diamonds, clubs, hearts, then spades, before any swap. The deal is reshuffled if one of those deciding 3s is itself spare.
- Asshole Taiti swap is automatic: the Asshole's two best for the King's two lowest, the Jack's best for the Queen's lowest.
- Asshole Taiti: when last round's Asshole wins a hand (everyone else passes, or the Asshole goes out), ranks turn over until the round ends. It happens once a round and is a house rule switch.
- Asshole Taiti: when a player goes out, the hand ends at once and the next player still in leads anything.
- Asshole Taiti has a clown leaderboard: how often each player finished as the Asshole. It stays on the table during play and lasts as long as the table, like the scores.
- Taiti tables show up to four earlier plays layered under the latest one, two on small phones.
- Only Ban Luck plays for chips. The other games keep their own scores.
- Ban Luck uses play chips, never real money. Everyone starts a table with 200, and everyone but the banker bets 1 to 50 before the deal. `CHIPS` and `MAXBET` in `engine.js` set the amounts, and `pay()` settles a round.
- Chips always add up: nobody pays more than they have. A player with none gets another 200 at the next deal, and the chips list counts it against them.
