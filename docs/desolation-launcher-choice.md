# Desolation Squad launcher choice

Verified against the user's photograph of the current Codex: Space Marines Desolation Squad card, supplied October 10, 2026.

The card makes the Superfrag-to-Superkrak replacement apply to all models in the unit. The Sergeant may replace either launcher with a Vengor. The imported tree incorrectly exposed individual Marine quantities and hid Sergeant choices based on whether at least one Marine had the matching launcher.

The source repair marks the two weapon groups as a linked squad choice and removes those visibility modifiers. Choosing either standard launcher equips all four Marines and the Sergeant; an equipped Vengor is retained when the Marine choice changes. Choosing a standard launcher on the Sergeant also changes the Marines. Removing Vengor restores the squad's current launcher. Both standard choices remain visible.

Existing mixed saves retain their selections and report a loadout error until a squad choice is selected. Selection IDs, weapon profiles, and the MFM Vengor price are retained. The repair applies to all twelve chapter catalogues.

Regression coverage: test/desolation-squad-launchers.test.js exercises both server and browser engines, chapter variants, reverse switching, Vengor preservation and pricing, weapon counts, and mixed-save validation.
