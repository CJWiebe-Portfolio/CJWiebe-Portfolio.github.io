# Audio fix list

Every sound the game uses, sorted into folders that match the volume sliders on the Options page.
Measured on 2026-11-26. Loudness is in LUFS (closer to 0 is louder).

## How to fix a folder in Audacity

1. **Tools → Macros**: make a macro with *Loudness Normalization* (perceived loudness, target from the table below) then *Fade Out*.
2. **Apply Macro → Files…** and pick every file in the folder. Export over the same file names.
3. Files marked *too short* (under 0.5 s) can't be measured that way: use *Effect → Normalize* to a -3 dB peak instead.
4. Cut the silence at the start where the notes say *trim*.
5. Tick the file off below, then fine-tune in-game with `SOUND_VOLUME` in `js/common.js`.

| Folder | Target | Volume slider |
|---|---|---|
| music/ | -21 LUFS (already there) | Music |
| ambience/ | -30 LUFS | Ambience |
| zombies/ | -18 LUFS (screams -16) | Zombies |
| voices/ | -18 LUFS | Voices |
| interface/ | -24 LUFS | Interface |
| effects/ (all subfolders) | -20 LUFS | Effects |

*Change* is how far each file is from its folder's target.
`importing audio/` was left as is: those files aren't used by the game yet.

## music/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | another_tally_theme.mp3 | another_tally_background_music.mp3 | music playlist | -20.9 | 200.1 | OK | trim 0.50 s silence at start |
| [ ] | ash_and_static.mp3 | music_ash_and_static.mp3 | music playlist | -21.0 | 204.0 | OK |  |
| [ ] | empty_streets.mp3 | music_empty_streets.mp3 | music playlist | -21.0 | 216.0 | OK |  |
| [ ] | last_light.mp3 | music_last_light.mp3 | music playlist | -21.0 | 192.0 | OK |  |
| [ ] | night_watch.mp3 | music_night_watch.mp3 | music playlist | -21.0 | 210.1 | OK |  |

## ambience/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | day.mp3 | day(ambiance).mp3 | ambDay | -53.7 | 164.9 | +24 dB | Very quiet; ~20 dB below morning, ~28 dB below evening. |
| [ ] | day_extra.mp3 | day(occational-ambiance).mp3 | ambDayExtra | -29.3 | 85.7 | OK | 85 s long and fades the music out while it plays (MUSIC_YIELDS_TO in common.js). |
| [ ] | evening_1.mp3 | evening(ambiance).mp3 | ambEvening | -25.7 | 157.8 | -4 dB | Picked at random with evening_2, which is ~9 dB quieter; trim 0.18 s silence at start |
| [ ] | evening_2.mp3 | evening(ambiance2).mp3 | ambEvening | -34.6 | 79.5 | +5 dB | Picked at random with evening_1, which is ~9 dB louder; trim 0.16 s silence at start; clips (peak 0.6 dB) |
| [ ] | frogs_and_geese.mp3 | frogs_and_goose(ambiance).mp3 | birds | -34.7 | 64.7 | +5 dB |  |
| [ ] | morning.mp3 | morning(ambiance).mp3 | ambMorning | -33.9 | 296.1 | +4 dB |  |
| [ ] | morning_rooster.mp3 | morning(rooster).mp3 | rooster | -26.5 | 2.6 | -4 dB |  |
| [ ] | night.mp3 | night(ambiance).mp3 | ambNight | -41.0 | 180.1 | +11 dB |  |
| [ ] | rain.mp3 | rain.mp3 | rain | silent | 362.4 | replace | **BROKEN — the whole file is silent.** Replace it. |
| [ ] | wind.mp3 | windy_ambiance.mp3 | wind | -35.3 | 181.3 | +5 dB |  |

## zombies/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | dying.mp3 | zombie_dying.mp3 | zombieDying | -25.9 | 8.1 | +8 dB |  |
| [ ] | female_screams.mp3 | zombie_female(screams).mp3 | zombieShout, zombieScream | -8.9 | 3.9 | -9 dB | Loudest file in the game; clips (peak 0.8 dB) |
| [ ] | horde.mp3 | zombie_horde.mp3 | horde | -32.7 | 30.5 | +15 dB | trim 0.24 s silence at start |
| [ ] | horde_closeup.mp3 | zombie_horde(closeup).mp3 | hordeClose | -13.2 | 8.1 | -5 dB | trim 0.18 s silence at start |
| [ ] | male_call.mp3 | zombie_male(call).mp3 | zombieGroan, zombieShout | -19.3 | 8.1 | OK |  |
| [ ] | male_scream_1.mp3 | zombie_male_scream_1.mp3 | zombieScream | -11.2 | 6.0 | -7 dB |  |
| [ ] | male_scream_2.mp3 | zombie_male_scream_2.mp3 | zombieScream | -12.2 | 6.0 | -6 dB |  |
| [ ] | male_scream_3.mp3 | zombie_male_scream_3.mp3 | zombieScream | -11.7 | 6.0 | -6 dB |  |
| [ ] | male_scream_4.mp3 | zombie_male_scream_4.mp3 | zombieScream | -11.5 | 6.0 | -6 dB |  |
| [ ] | male_screams.mp3 | zombie_male(screams).mp3 | zombieShout, zombieScream | -13.3 | 8.1 | -5 dB |  |
| [ ] | male_shout.mp3 | zombie_male(shout).mp3 | zombieShout | -14.4 | 4.4 | -4 dB | trim 0.39 s silence at start |
| [ ] | male_spotting.mp3 | zombie_male_spotting_enemy.mp3 | zombieSpotted | -19.3 | 8.0 | OK | trim 0.55 s silence at start |
| [ ] | zombie_individual.mp3 | zombie_individual.mp3 | zombie, zombieGroan, zombieShout, zombieAttack | -20.1 | 5.7 | +2 dB |  |

## voices/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | arguing.mp3 | arguing.mp3 | arguing | -31.1 | 30.0 | +13 dB |  |
| [ ] | cough_female.mp3 | female(cough).mp3 | cough | -18.9 | 0.9 | OK |  |
| [ ] | cough_male.mp3 | male(cough).mp3 | cough | -10.6 | 0.9 | -7 dB | Very loud for a cough. |
| [ ] | dying_female.mp3 | female-dying.mp3 | dyingFemale | too short | 0.4 | Normalize peak to -3 dB |  |
| [ ] | dying_male.mp3 | male-dying.mp3 | dyingMale | too short | 0.4 | Normalize peak to -3 dB |  |
| [ ] | grunt_female.mp3 | female-grunt.mp3 | hurtFemale | -11.7 | 0.4 | Normalize peak to -3 dB |  |
| [ ] | grunt_male.mp3 | male-grunt.mp3 | hurtMale | -16.1 | 0.4 | Normalize peak to -3 dB |  |
| [ ] | hello_woman.mp3 | hello(women).mp3 | helloWoman | -25.3 | 1.0 | +7 dB | trim 0.19 s silence at start |

## interface/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | click.mp3 | click.mp3 | click | too short | 0.3 | Normalize peak to -3 dB |  |
| [ ] | menu_select.mp3 | menu_select.mp3 | menu | -27.9 | 0.5 | Normalize peak to -3 dB |  |
| [ ] | page_turn.mp3 | paper(next-page).mp3 | turnPage | -29.3 | 0.6 | +5 dB |  |
| [ ] | typewriter.mp3 | type-writer.mp3 | typewriter | -46.1 | 20.0 | +22 dB | trim 0.40 s silence at start |

## effects/building/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | cardboard_box.mp3 | cardboard_box.mp3 | cardboardBox | -22.0 | 0.9 | +2 dB |  |
| [ ] | hammering.mp3 | building(hammering).mp3 | buildingHammering | -20.4 | 1.5 | OK | trim 0.32 s silence at start; clips (peak 1.0 dB) |
| [ ] | rubbish_pile.mp3 | rubbish_pile.mp3 | rubbish | -21.9 | 1.5 | OK |  |
| [ ] | rusty_metal.mp3 | rusty_metal.mp3 | rustyMetal | -36.7 | 6.2 | +17 dB |  |
| [ ] | shovel.mp3 | shovel_digging.mp3 | shovel | -35.2 | 8.1 | +15 dB |  |
| [ ] | tally.mp3 | tally.mp3 | tally | too short | 0.4 | Normalize peak to -3 dB |  |
| [ ] | wood_cutting.mp3 | wood_cutting.mp3 | woodCutting | -33.7 | 1.9 | +14 dB | trim 0.21 s silence at start |
| [ ] | wood_splitting.mp3 | wood_splitting.mp3 | woodSplitting | -26.1 | 2.2 | +6 dB | trim 0.24 s silence at start |

## effects/doors/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | door_closing.mp3 | door_closing.mp3 | doorClose | -23.6 | 0.9 | +4 dB | **Identical to door_opening.mp3.** Replace with a real closing sound. |
| [ ] | door_opening.mp3 | door_opening.mp3 | doorOpen | -23.6 | 0.9 | +4 dB | Same file as door_closing.mp3 (this one is fine as the opening sound). |
| [ ] | knock.mp3 | door_knock.mp3 | knock | -12.8 | 0.8 | -7 dB |  |
| [ ] | knock_hard.mp3 | door_knocking(intense).mp3 | knockHard | -14.4 | 2.1 | -6 dB | clips (peak 0.1 dB) |
| [ ] | knock_soft.mp3 | door_knocking(soft).mp3 | knockSoft | -21.9 | 1.8 | OK |  |
| [ ] | lock_click.mp3 | lock-click.mp3 | lockClick | too short | 0.3 | Normalize peak to -3 dB | trim 0.30 s silence at start |
| [ ] | rusty_door.mp3 | rusty_door.mp3 | rustyDoor | -38.0 | 7.0 | +18 dB |  |
| [ ] | rusty_hinges.mp3 | rusty_hindges.mp3 | rustyHinges | -39.7 | 7.9 | +20 dB |  |

## effects/events/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | dog_bark.mp3 | dog_barking.mp3 | dogBark | -16.4 | 1.9 | -4 dB |  |
| [ ] | dog_whine.mp3 | dog_whinning.mp3 | dogWhine | -19.7 | 2.6 | OK |  |
| [ ] | freezing.mp3 | freezing.mp3 | freezing | -33.5 | 3.4 | +14 dB |  |
| [ ] | guitar.mp3 | guitar.mp3 | guitar | -13.7 | 5.2 | -6 dB |  |
| [ ] | radio_static.mp3 | radio_static.mp3 | radioStatic | -25.1 | 13.3 | +5 dB |  |
| [ ] | rats.mp3 | rats.mp3 | rats | -35.0 | 5.0 | +15 dB |  |
| [ ] | shop_bell.mp3 | shop_door_bell(trader).mp3 | shopBell | -18.2 | 1.4 | OK | trim 0.34 s silence at start; clips (peak 1.0 dB) |

## effects/footsteps/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | across_a_room.mp3 | footprints_across_a_room.mp3 | footsteps | -34.0 | 7.2 | +14 dB |  |
| [ ] | careful_walking.mp3 | careful_walking.mp3 | carefulWalking | -32.5 | 12.1 | +12 dB |  |
| [ ] | on_glass.mp3 | footsteps_on_glass.mp3 | glassSteps | -29.9 | 8.8 | +10 dB |  |
| [ ] | on_snow.mp3 | walking_on_snow.mp3 | snowSteps | -25.2 | 6.4 | +5 dB | clips (peak 0.5 dB) |

## effects/searching/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | books.mp3 | searching_books.mp3 | searchBooks, rummage | -33.3 | 22.1 | +13 dB | trim 0.59 s silence at start |
| [ ] | desk.mp3 | searching_desk.mp3 | searchDesk, rummage | -24.5 | 5.9 | +4 dB |  |
| [ ] | kitchen_drawer.mp3 | opening_kitchen_drawer.mp3 | drawer, rummage | -18.5 | 2.3 | OK |  |
| [ ] | rusty_cabinet.mp3 | rusty_cabinet.mp3 | cabinet, rummage | -32.8 | 2.8 | +13 dB |  |
| [ ] | toolbox.mp3 | searching_toolbox.mp3 | searchToolbox, rummage | -22.9 | 21.7 | +3 dB | clips (peak 2.1 dB) |

## effects/shelter/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | can_drop.mp3 | soda_can_falling.mp3 | canDrop | -21.5 | 1.4 | OK | trim 0.24 s silence at start |
| [ ] | can_jiggle.mp3 | soda_can_jiggle.mp3 | canJiggle | -23.3 | 2.3 | +3 dB |  |
| [ ] | can_open.mp3 | soda_can_opening.mp3 | canOpen | -18.5 | 1.1 | OK | trim 0.23 s silence at start; clips (peak 0.6 dB) |
| [ ] | fire_crackle.mp3 | fire_cracking.mp3 | fireCrackle | -56.8 | 10.1 | +37 dB | Quietest file in the game; mostly silent after 3 s. |
| [ ] | generator_off.mp3 | generator(shuttingdown).mp3 | generatorOff | -36.3 | 13.6 | +16 dB |  |
| [ ] | generator_pull.mp3 | generator(pull-cord).mp3 | generator | -27.2 | 1.6 | +7 dB |  |
| [ ] | glass_break.mp3 | small_glass_shattering.mp3 | glassBreak | -15.5 | 1.3 | -4 dB | trim 0.17 s silence at start |
| [ ] | healing.mp3 | healing.mp3 | healing | -23.2 | 2.5 | +3 dB | trim 0.15 s silence at start |
| [ ] | jar_close.mp3 | closing_jar.mp3 | closeJar | -26.5 | 1.0 | +6 dB | trim 0.23 s silence at start |
| [ ] | jar_open.mp3 | opening_jar.mp3 | openJar | -26.1 | 1.0 | +6 dB |  |
| [ ] | light_switch.mp3 | light_switch.mp3 | lightSwitch | -20.8 | 0.8 | OK | clips (peak 0.9 dB) |
| [ ] | match.mp3 | lighting_a_match.mp3 | match | -22.1 | 2.2 | +2 dB | clips (peak 2.4 dB) |
| [ ] | old_fridge.mp3 | old_fridge(ambiance).mp3 | fridge | -39.9 | 8.4 | +20 dB |  |
| [ ] | pill_cap.mp3 | plastic_cap_opening.mp3 | pillCap | -28.9 | 2.7 | +9 dB |  |
| [ ] | stove.mp3 | turning_on_stove.mp3 | stove | -25.2 | 5.3 | +5 dB | trim 0.24 s silence at start; clips (peak 0.2 dB) |
| [ ] | water_into_glass.mp3 | water_into_glass.mp3 | pourWater | -25.1 | 3.5 | +5 dB | trim 0.15 s silence at start |

## effects/weapons/

| Done | File | Was | Used as | LUFS | Length (s) | Change | Notes |
|---|---|---|---|---|---|---|---|
| [ ] | gun_cocking.mp3 | gun_cocking.mp3 | cock, guardReady | -20.2 | 2.6 | OK | trim 0.78 s silence at start |
| [ ] | pistol_shot.mp3 | pistol_shot.mp3 | gunshot | -24.3 | 0.8 | +4 dB |  |
| [ ] | reloading.mp3 | weapon_reloading.mp3 | reload | -27.8 | 1.7 | +8 dB | trim 0.21 s silence at start |
| [ ] | swing_1.mp3 | wooshing_weapon.mp3 | swing | -22.3 | 1.2 | +2 dB |  |
| [ ] | swing_2.mp3 | wooshing_weapon2.mp3 | swing | -21.2 | 1.2 | OK |  |
| [ ] | swing_3.mp3 | wooshing_weapon3.mp3 | swing | -19.1 | 1.2 | OK |  |
| [ ] | weapon_adjustment.mp3 | weapon_adjustment.mp3 | guardReady | -35.7 | 1.9 | +16 dB | trim 0.22 s silence at start |
| [ ] | weapon_bolt.mp3 | weapon_bolt.mp3 | gunJam | -23.8 | 0.8 | +4 dB |  |
| [ ] | weapon_cocking_1.mp3 | weapon_cocking.mp3 | guardReady | -23.5 | 1.0 | +4 dB | trim 0.20 s silence at start; clips (peak 0.7 dB) |
| [ ] | weapon_cocking_2.mp3 | weapon_cocking2.mp3 | guardReady | -25.1 | 0.8 | +5 dB |  |
