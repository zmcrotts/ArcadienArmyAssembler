# Add Units tag whitelist

Status: approved and implemented for the Add Units screen.

Show these keywords when the unit has them, in this order:

| Group | Allowed tags |
| --- | --- |
| Roster role | Epic Hero, Battleline, Dedicated Transport (omit the current section label) |
| Unit type | Infantry, Mounted, Beast, Swarm, Vehicle, Monster (Characters only) |
| Size and movement | Titanic, Fly; Aircraft and Walker for Characters only |
| Useful rules | Transport, Psyker, Synapse |
| Rules-relevant groups | Explicit chapter, Chaos allegiance/legion, and specialist-group whitelist in `addUnitTags` |

Match complete keywords, case-insensitively; normalize plural forms for display
(for example, Beasts → Beast). Deduplicate after normalization.

Never repeat Character or the current section label in row tags. Show unit types
only for Character units, including Characters in the Epic Hero section.

Include specific chapters and rules-relevant groups across armies: Space Marine
chapters and armour groups; Death Company, Deathwing and Ravenwing; Chaos gods,
legions and Daemon groups; Drukhari Kabals, Wych Cults and Covens; Aeldari groups;
Necron cults; Kroot and Battlesuits; Mechanicus, Ork, Tyranid, Guard, Imperial
Agents, Sisters, Votann and Knight groups. Only explicitly listed whole keywords
are displayed. Read whitelisted `Faction:` keywords without the prefix. Normalize
Undivided to Chaos Undivided, deduplicating the two spellings.

Exclude unit and model names, broad faction names such as Imperium, Chaos and
Adeptus Astartes, flavour labels such as Great Devourer, and unlisted keywords.
Keep the complete keyword list in datasheets and retain it for search and rules.

Keep model count as separate information after the displayed tags. Show allowed
tags in the order above rather than taking the first four source keywords.

Examples:

- Parasite of Mortrex: Infantry · Fly · Synapse · 1 model
- Tervigon: Monster · Psyker · Synapse · 1 model
- Winged Hive Tyrant: Monster · Fly · Psyker · Synapse · 1 model
- Dakkajet with Flyboss: Vehicle · Aircraft · Fly · 1 model
- Ordinary non-Character flyer: Fly · 1 model

Examples show intended formatting; each tag must actually be present in the
unit's effective keywords. Do not infer tags from a unit's name.

Synapse and the approved rules-relevant group tags remain visible regardless of
the unit's section. Do not infer allegiance or groups from a unit's name.
