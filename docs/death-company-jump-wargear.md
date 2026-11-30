# Death Company Marines with Jump Packs wargear

Source: user-supplied current app wargear screenshot, October 11, 2026.

Per five models, independent replacements allow: one Power Fist, one Eviscerator, two Power Weapons, one Hand Flamer, one Inferno Pistol, and two Plasma Pistols. All six limits double for ten models. Each model retains one pistol and one melee weapon.

The current pinned Codex tree now uses those caps without cross-weapon decrements. Up to all ten models may use the alternate equipment controls. The older manual Blood Angels override applies only to legacy definitions without the pinned Codex source; it no longer replaces the current tree with paired lanes and shared caps.

Saved manual option IDs migrate to the native weapon choices during hydration. A paired option contributes both weapons, unused slots receive their normal Chainsword and Heavy Bolt Pistol, and the retired IDs are removed. The migration is idempotent.

Tests exercise the server and browser engines at five and ten models, independent and simultaneous upgrades, over-limit rejection, baseline weapon counts, saved paired equipment migration, and active ruleset override ordering.
