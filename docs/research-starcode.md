# Research for Starcode (Wang 2200 word and code family)

Written 2026-12-14. Starcode is Verse's answer to the word and code games on the Wang 2200 (MobyGames lists Hangman (1975, two entries), Cryptogram Game (1975), Cows and Moos (1975) and Mastermind II (1977): <https://www.mobygames.com/platform/wang2200/>, listing copied in /workspace/wang-vs/opponent-study.md section 9). Verse had no word or code game. Pages were opened on 2026-12-14; nothing is copied, only documented rules and measured numbers.

## What the modern best does (sources)

| Idea | Source | Starcode's take |
|---|---|---|
| Daily word, same for everyone, six tries, colour feedback, hard mode "requires players to use any revealed green or yellow letters", dark and high-contrast (orange and blue) modes | Wordle, <https://en.wikipedia.org/wiki/Wordle> | **Word** with a daily seed per mode, hard mode (greens stay put, yellows come back), a high-contrast switch, and shapes on tiles so colour is never the only clue |
| Answers come from a small common list, guesses from a bigger list; the original has 2,315 answers and about 10,657 other guesses | Absurdle write-up, <https://qntm.org/absurdle> | 2,000 common answers, 6,636 more accepted guesses, built from public sources (below) |
| Adversarial variant: the game never fixes a word, it keeps the largest group of words still possible | Absurdle, <https://qntm.org/absurdle> | **Trickster**: same idea, fewest guesses wins, with the coach on tap |
| Boards played together | Wordle spin-offs (Dordle, Quordle) | **Twin** (2 boards, 7 tries) and **Quad** (4 boards, 9 tries) share every guess |
| Mastermind: 6 colours, 4 pegs, 1,296 codes; Knuth (1976) showed a solver always wins in five guesses or fewer | <https://en.wikipedia.org/wiki/Mastermind_(board_game)> | **Code**; the coach plays Knuth's rule (smallest worst-case group) and measured max 5 |
| Bulls and Cows (the Wang "Cows and Moos" ancestor): digits, no repeats, hits in place and out of place; MOO ran on early mainframes | <https://en.wikipedia.org/wiki/Bulls_and_Cows> | **Digits** |
| Hangman: wrong guesses are punished by a drawing of a hanged figure, usually six strokes | <https://en.wikipedia.org/wiki/Hangman_(game)> | **Lantern**: same game, a happy face: seven paper lanterns, each wrong letter dims one |

## Word lists (data, with licences as far as I could check)

- Valid words: ENABLE, <https://norvig.com/ngrams/enable1.txt> (172,819 words; widely described as public domain).
- Common-word order: Knuth's five-letter GraphBase list, <https://norvig.com/ngrams/sgb-words.txt> (5,755 words, most common first), intersected with ENABLE and with real usage counts from <https://norvig.com/ngrams/count_1w.txt> (Google Web Trillion Word Corpus). Norvig's code is MIT; the data files carry no separate licence line on <https://norvig.com/ngrams/>, so only a *selection* of words (facts, not text) is kept.
- Secret words = top 2,000 of that list, minus plurals, past tenses and a block list of rude, grim or adult words. Lantern words = the 4,000 most common 5 to 10 letter ENABLE words with the same filters.
- Script: `/workspace/starcode/mkwords.mjs` (kept beside the data); output `void-live-deploy/lib/starcode/words.js`.

## Measured results (my own runs of the real engine, tools/starcode.test.mjs and the measure script)

See the journal entry for numbers: Word coach average and worst, Trickster, Quad, Code (colours) and Digits solves, Lantern win rate.

## Gaps

- Cryptogram (Wang 2200 title) is not in this first version; it needs a set of original quotes written for it. Noted as the next mode.
- I did not run any Wang 2200 game; rules above come from public descriptions only.
