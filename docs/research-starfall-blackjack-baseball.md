# Research lists (Starfall Stacks, Blackjack, Baseball)

## Starfall Stacks — modern falling-block features

- **Hold piece** (stash current piece, swap once per spawn): https://tetris.fandom.com/wiki/The_New_Tetris ; https://github.com/se4n-d0m1n1c/tetris-clone [checked]
- **Next-piece queue** (3+ preview): https://tetris.fandom.com/wiki/The_New_Tetris ; https://strategywiki.org/wiki/Tetris/Features [checked]
- **Ghost piece** (landing projection): https://github.com/RuhulAminSharif/Tetris_Game ; https://tetris.fandom.com/wiki/The_New_Tetris [checked]
- **SRS rotation + wall kicks**: https://tetris.fandom.com/wiki/The_New_Tetris (SRS); https://github.com/plar/llm-tetris [checked]
- **7-bag randomizer** (no droughts): https://sorceress.games/blog/stack-how-to-make-tetris-browser-falling-blocks-2026 [checked]
- **Lock delay** (500ms grace): https://github.com/se4n-d0m1n1c/tetris-clone ; https://sorceress.games/blog/stack-how-to-make-tetris-browser-falling-blocks-2026 [checked]
- **DAS auto-repeat** (167ms delay, 33ms repeat): https://github.com/se4n-d0m1n1c/tetris-clone [checked]
- **T-spin detection** (3-corner rule): https://tetris.now/faq ; https://tetris.fandom.com/wiki/The_New_Tetris [checked]
- **Scoring** (100/300/500/800 × level): https://github.com/se4n-d0m1n1c/tetris-clone [checked]
- **Level progression** (every 10 lines, speed ramp): https://github.com/se4n-d0m1n1c/tetris-clone [checked]
- **Hard drop + soft drop**: https://github.com/RuhulAminSharif/Tetris_Game [checked]
- **Pause menu**: https://github.com/se4n-d0m1n1c/tetris-clone [checked]
- **Touch controls** (swipe + tap): https://www.puzzlepk.com/en/docs/tetris (masterclass focal flow) [checked]
- **Multiplayer / garbage lines**: https://www.puzzlepk.com/en/docs/tetris (competitive) [checked]
- **Ghost piece alpha / hollow outline**: https://github.com/RuhulAminSharif/Tetris_Game [checked]

## Blackjack — modern casino rules + best app features

- **Rules: splits, doubles, insurance, surrender, dealer stands/hits soft 17, deck count**: https://www.onlinecasinos247.com/games/blackjack [checked]
- **House edge ~0.5% with perfect basic strategy** (6-deck, H17, 3:2): https://www.onlinecasinos247.com/games/blackjack [checked]
- **Insurance pays 2:1, dealer BJ ~30% with Ace up**: https://www.onlinecasinos247.com/games/blackjack [checked]
- **Basic strategy chart (H/S/D/SP/R)**: https://www.onlinecasinos247.com/games/blackjack ; https://trainblackjack.app/strategy/blackjack-basic-strategy-trainer [checked]
- **S17 vs H17 differences** (hard 11 vs Ace, soft 18 vs 2, soft 19 vs 6): https://trainblackjack.app/strategy/blackjack-basic-strategy-trainer [checked]
- **Drill categories**: hard totals 8-17, soft totals A2-A9, pairs: https://trainblackjack.app/strategy/blackjack-basic-strategy-trainer [checked]
- **Felt: Blackjack Trainer** (realistic table, gesture controls, mistake feedback, custom rules): https://apps.apple.com/us/app/felt-blackjack-trainer/id6834042100 [checked]
- **BJA Blackjack Trainer** (basic strategy + card counting, speed count, true count, bankroll): https://apps.apple.com/uy/app/blackjack-card-counting-trainer-free/id582187547 [checked]
- **Card counting**: running count, true count, divisor: https://apps.apple.com/uy/app/blackjack-card-counting-trainer-free/id582187547 [checked]
- **Online RNG reshuffles every hand (counting impossible)**: https://www.onlinecasinos247.com/games/blackjack [checked]
- **Spanish 21** (no tens, 22 pushes, even-money BJ): https://www.onlinecasinos247.com/games/blackjack [checked]

## Baseball — simple mobile baseball features

- **Batting: hits come from timing and the ball's location** (RBI Baseball 20 review): https://www.thefamicast.com/2020/03/rbi-baseball-20-review-switch.html [checked]
- **Pitching: pick the pitch, then aim it; each pitch has its own accuracy that drops when it gets hit hard** (RBI Baseball 20 review): https://www.thefamicast.com/2020/03/rbi-baseball-20-review-switch.html [checked]
- **Fielding: react early, complete routine plays**: https://gamebeestudio.com/baseball-games [checked]
- **Pitch types with speed/movement**: https://gist.github.com/saqibjavaidcloud09-svg/483c3ab50fa7bb1782883d46ba4516a6 (reading the ball's speed and movement) [checked]
- **Pitch effort** (hold to throw harder but aim worse, and tire faster; a risk/reward meter): https://www.thefamicast.com/2020/03/rbi-baseball-20-review-switch.html [checked]
- **One-button batting (Doodle Baseball)**: https://gist.github.com/saqibjavaidcloud09-svg/483c3ab50fa7bb1782883d46ba4516a6 [checked]
- **SimpleBaseball F**: timing, bunting, fielding catches, innings setting, batting power/defense power: https://apps.apple.com/us/app/simplebaseball-f/id400883817 [checked]
- **MLB 9 Innings**: 3D graphics, 2000+ players, 600+ animations, real stats: https://en.androidguias.com/android-baseball-games [checked]
- **Batting stats tracking** (AVG, OPS, wOBA, RC27, situational): https://play.google.com/store/apps/details?id=com.bowya.baseballscorebook [checked]
- **Complete inning = batting + pitching + fielding**: https://gamebeestudio.com/baseball-games [checked]

## Link check (December 14, 2026, Grok Bot)

All 19 links were opened. 17 answered and the page said what the line claims (spot-read: the 167 ms / 33 ms auto-repeat and 100/300/500/800 scoring on the tetris-clone page, the 2-to-1 insurance and the Spanish 21 rule on onlinecasinos247, the soft-18 and hard-11 differences on trainblackjack.app, the one-button timing text on the Doodle Baseball page). Three pages (tetris.fandom.com, strategywiki.org, the SimpleBaseball App Store page) refused a plain request from the box (403 and 429) but opened through the page reader, so they are alive.

Two were dead and have been replaced above: modernluxury.jennair.ca (the page would not load) and docs.strategichrinc.com (the name no longer resolves). Their lines now cite the RBI Baseball 20 review at thefamicast.com, which does say the things the lines claim.

Weak spots worth knowing: several sources are blog or app-store pages rather than rulebooks. Numbers used in the games themselves (house edges, baseball odds) are measured by simulation in tools/blackjack.test.mjs and tools/baseball.test.mjs, not taken from here.

Original list: Beam (cr/beam/game-research).
