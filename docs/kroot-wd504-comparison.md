# Kroot Crusade rules and New Recruit comparison

Compared the eight supplied White Dwarf 504 photos with the New Recruit Warhammer 40,000 11th Edition Crusade Force editor and the bundled wh40k-11e-vflam catalogue. Photo numbers follow attachment order. The photos govern the printed rules below. Catalogue conditions describe this project's snapshot and may differ from the live service.

## Switches and observed behavior

| Control | New Recruit and local data | WD 504 |
|---|---|---|
| Configuration → Show/Hide Options → Crusade Options | White Dwarf content enables the Kroot choice. The catalogue also uses this switch for WD traits and relics. | A supplement to core Crusade. |
| Order of Battle → Crusade Faction | Choose exactly one within the T’au catalogue. T’au Empire defaults to Expanding the Empire with Diplomat Points, Military Points and Star Systems. Kroot hides that panel and shows Shapers of Pacts. | Photo 1 adds the Kroot faction keyword and sets army composition rules. The photos do not specify how to migrate T’au campaign progress. |
| Current Campaign | Optional single choice among No GW Campaign, Armageddon, Nachmund Gauntlet, Pariah Nexus and Tyrannic War. Supply Limit, Requisition Points, Battle Tally and Victories stay shared. | Normal Crusade bookkeeping continues. |
| Shapers of Pacts | Local catalogue checks the Kroot faction selection. Live Kroot showed a target range of 3–18. Switching to T’au retained populated Pact fields with a 0–18 range. | Photo 2 requires a Kroot Character in the force and no active Pact to shape one. No explicit Kroot Army Faction requirement in this paragraph. |
| Unit → Crusade → Battle Honours | At 51 XP a Kroot Flesh Shaper offered Codex and White Dwarf tables together, plus six Strains. Local Strains check both faction choice and unit keyword. | Photos 4–8 give separate conditions for traits, relics and Strains. A visible option alone does not grant an award. |

The original displayed Difficulty 3/1, Employer 0/1 and Task 0/1. On a duplicate, selecting Challenging, Shady Go-between and Assassination left the saved target at 3 instead of 12. Disabling WD with Kroot selected allowed a temporary 2/1 faction state. Once deselected, Kroot disappeared. Existing Pact values could remain visible. These are retained or invalid states, not evidence of permission to choose two factions. At 0 XP the initial new character showed only weapon modifications under honours. Returning from Legendary to 0 left more controls visible. Avoid inferring a universal rank rule from that UI.

Local cross-check in [T’au Empire](../data/rulesets/wh40k-11e-vflam/T'au%20Empire.json) around lines 42687–42732 and 43138–45165. Faction group `94e0-2110-9dd1-0ab5`, Kroot choice `6ef3-61ac-4974-0b11`, Kroot keyword `79c5-9fc4-7b97-7c3f`, Pact group `8ac6-e791-ef85-16c1`, White Dwarf switch `c00c-b9d6-e0f7-4c37`. The keyword and choice have distinct IDs.

## Army and force

For a mustered Kroot army, cap non-Kroot T’au Empire units at 500 points for Incursion, 1,000 for Strike Force or 1,500 for Onslaught. Apply this to the battle army, separate from Order of Battle supply. A non-Kroot T’au model cannot be Warlord. Units with For the Greater Good retain its use. NR still listed T’au characters under Kroot. Warlord enforcement and ally limits were not tested.

With WD enabled, evaluate each printed trigger separately. A force containing Kroot qualifies for the requisition list. A mustered army containing Kroot qualifies for the agendas. Traits check the Kroot unit type and relics require a Kroot Character. The printed section triggers support mixed forces on a literal reading. The photos do not explicitly resolve simultaneous use of two faction campaign systems.

## Pact lifecycle (photos 2–4)

Roll two separate D6 per column, keeping one result per column. Doubles offer one choice. Add the three chosen ratings for the target and start progress at zero. NR exposes selectors, a manual target, points and one optional setback.

| Rating | Employer | Task | Difficulty | Setback on separate D6 |
|---|---|---|---|---|
| 1 | Trusted Ally | Scouting | Simple and Safe | Ambushed — Warlord takes D3 mortal wounds at the start of the first turn |
| 2 | Reliable Contact | Treasure Hunting | Low Risk | Betrayed — subtract 1 from each friendly Out of Action test after this battle |
| 3 | Neutral Party | Escort | Challenging | Doubting the Pact — once this battle at Command phase start, opponent may pick one enemy unit and Battle-shock it on 2+ |
| 4 | Shady Go-between | Hunting | Risky | Isolated — no arrivals from Reserves in rounds 1–2 |
| 5 | Scheming Lieutenant | Assassination | Daunting | Outmatched — opponent starts with 1 CP |
| 6 | Terrifying Warlord | Terror Raid | Dangerous | Waylaid — at the **end** of Declare Battle Formations randomly move one unit outside Reserves to Strategic Reserves regardless of capacity. NR preview says opening. |

After mustering each battle, a setback occurs on a D6 result at most the lower of employer and difficulty, except 6 always passes. Roll a separate D6 for the effect. Employer 4 and difficulty 3 trigger on 1–3.

Score 1 for finishing the battle and 1 for winning. Add agenda points and only the applicable task bonus.

| Task | Additional points |
|---|---|
| Scouting | 1 per Kroot unit wholly within 9 inches of the opposing battlefield edge at battle end |
| Treasure Hunting | 1 per controlled objective outside your deployment zone at battle end |
| Escort | No dedicated row in photo 3. Safe Passage can score separately. |
| Hunting | 1 per enemy Monster or Vehicle unit destroyed by Kroot |
| Assassination | 1 per enemy Character unit destroyed by Kroot |
| Terror Raid | 1 per pair of enemy units destroyed by Kroot, rounding down |

Complete at or above target. Use the target for the reward tier even if progress overshoots. Release the Pact. Abandoning before or after a battle instead requires rerolling 5s and 6s when next shaping.

| Target | Reward | Optional XP for one Kroot Character | Additional effect |
|---|---|---|---|
| 3–6 | Meagre Returns | 2 | May reroll 1s and 2s next time shaping |
| 7–10 | Fair Remuneration | 3 | First subsequent Rearm and Resupply costs 0 RP if used on Kroot |
| 11–14 | Rich Rewards | 3 | Add one new Kroot unit with one Strain within supply |
| 15–18 | Warriors’ Wealth | 5 | Add up to two new Kroot units with one Strain each within supply |

## Strains and awards (photos 4, 5 and 8)

Each Strain adds 1 Crusade point. Choose or roll D6 when a specific reward or exception grants one. Ordinary rank advancement alone does not qualify.

1. Great Endurance adds 2 inches of Move.
2. Predatory Swiftness permits Advance and Charge rerolls.
3. Corded Muscles adds 1 melee Attack and Strength. NR uses singular Muscle.
4. Lethal Instincts permits Hit rerolls against targets below Starting Strength.
5. Blade-sharp Senses treats the round as one higher for Strategic Reserves setup.
6. Leathery Resilience adds 1 Toughness.

Trait D6 bands in order are 1–2, 3–4 and 5–6. Infantry have Predators’ Pounce (no enemy Fire Overwatch against them), Vicious Instinct (melee Lethal Hits), Shiverquills (ranged Ignores Cover). NR spells the first Predator’s Pounce. Hounds have Honed Instincts (charge after Fall Back), Canny Hunters (improve melee AP by 1), Sharpminded (+1 OC). Mounted have Brute Instinct (+2 Strength on melee Extra Attacks), Predatory Roar (enemy Leadership worsens by 1 within 6 inches), Steedbond (Normal, Advance or Fall Back through non-Titanic models and terrain up to 4 inches high, allowing passage through enemy Engagement Range but no ending there).

NR showed Artificer at 6 XP, Antiquity at 31 and Legendary at 51, costing 1, 2 and 3 Crusade points respectively. Photo 8 lists tiers without defining XP thresholds.

- Artificer — Root-graven Weapon grants Hit and Wound rerolls for one chosen weapon without Extra Attacks. Stone of Pech grants the unit +1 to Hit below Starting Strength and also +1 to Wound below half. Unifier improves bearer Leadership and OC by 1.
- Antiquity — Eye of the Kalamandra gives a fixed 6-inch Advance and shooting after advancing. At’kah’s Talon requires the bearer’s unit to destroy an enemy unit in the Fight phase, then permits Kroot Out of Action rerolls and makes the first subsequent Repair and Recuperate free if used on Kroot.
- Legendary — Totem of Prok gives the bearer +2 Toughness, +2 Wounds and a 4+ invulnerable save.

## Requisitions (photo 6)

- Reshape the Pact, 2 RP after scoring. Regenerate one aspect and update the target.
- Sequester Artefact, 2 RP at battle end. For Treasure Hunting or Escort with at least 3 Pact points, spend 3 of them to grant a Kroot Character an Artificer relic.
- All for the Greater Good, 1 RP at battle end. Kroot XP from these agendas must meet the employer rating. Add 1 Pact point, or 2 for at least 6 XP.
- Fabled Hunter, 1 RP before battle. Add a temporary Kroot Lone-spear with a chosen Strain, exempt from Supply Used. Remove after battle.

## Agendas (photo 7)

- Safe Passage — designate a deployed Kroot escort at battle start. Its enemy destroyer gets 1 XP. At battle end award 1 XP and 1 Pact point each for remaining on the battlefield, being at least half strength and being wholly in enemy deployment. No Escort-only restriction is printed.
- A Feast for the Kinband — at round one start mark a deployed enemy unit containing a highest-Wounds enemy model. Kroot killer earns 3 XP. Destroyed prey grants 1 Pact point at battle end.
- A Prize for the Shapers — at round one start mark an enemy Character unit on the battlefield. Kroot killer earns 2 XP. Destruction adds 1 to the persistent Prize tally at battle end. At 3+ clear the tally when adding the next Kroot unit to give it a Strain.
- Trailblazers — at battle end one Kroot unit wholly inside each quarter can earn 1 XP per qualifying quarter.
- Find and Retrieve — at Movement phase end choose an eligible-to-shoot, unshocked Kroot unit in range of each unexplored objective outside your deployment zone with no enemy in range except Aircraft. Forgo shooting and charging that turn. At turn end remain in range with no enemies in range to explore and earn 1 XP. At least 3 XP across this agenda grants 1 Pact point.

The photographed overview mentions three badges without their criteria. The inspected editor did not expose the five agendas, four requisitions, reward resolution or Prize tally. No conclusion about other NR screens follows from that absence.
