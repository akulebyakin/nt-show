# Sync between Church Planning, NT Show and MultiTracks Playback

What the programs promise each other. Both sides build against this page; change it here first.

- **Church Planning** owns the songs, the words, the arrangements and the order of the service.
- **Playback** owns the time: it says with MIDI which slide comes now.
- **NT Show** owns what is on the screen, and tells Church Planning. The operator always wins over the automation.

## 1. The slides of an arrangement

Both sides count the slides the same way, so a number means the same slide everywhere.

1. Take the sections of the arrangement by `position`. A section with `repeatCount` 3 is played three times (at most 16). An empty `repeatCount` is 1.
2. Find the words of each section in the chart (the chart of the arrangement, or of the song if it has none):
   1. the chart section with the same label as `chordproLabel`, or `label` if it is empty. Case and spaces do not matter;
   2. otherwise a chart section of the same kind (`type`) that has words. With a number in the label ("2 куплет", "Verse 2", "Куплет II") it is the one with that number among the chart sections of this kind. Without a number it is the 1st, 2nd, 3rd... one, in the order the arrangement uses this kind without a number; when they run out, the last one.
3. Every 2 lines with words are one slide. Chords, comments and repeat marks such as "(x2)" are not words.
4. A section without words (an intro, an instrumental) is **one empty slide**. It has a number like any other.
5. Slides are numbered from 1 in the order they are played. Every repeat has its own numbers.

An arrangement without sections is played as its chart is written.

Example: intro, verse 1 (4 lines), chorus (4 lines) twice → intro 1, verse 2–3, chorus 4–5, chorus again 6–7.

Church Planning cuts the slides and gives them ready, with their numbers:

- `GET /api/v1/services/{id}/slide-map?linesPerSlide=2` for all songs of a service, with `songNumber` and `itemId`;
- `GET /api/v1/songs/{id}/slide-map?arrangementId=…&linesPerSlide=2` for one song. NT Show imports from this one.

A song has `parts` (`part`, `sectionPosition`, `turn`, `label`, `type`, `firstSlide`, `slideCount`), `slides` (`number`, `part`, `lines` as ChordPro in the key of the chart, `words` without chords; both are empty on an empty slide), `revision` and `warnings` (`WORDS_NOT_FOUND`, `TOO_MANY_SLIDES`). Every repeat is a part of its own. If the server answers 404, NT Show cuts the slides itself by the rule above.

If somebody edits the song in NT Show, its slides may no longer follow this rule. "Ready for the service" in NT Show finds this.

## 2. MIDI cues (Playback → NT Show)

| Cue | Note | Velocity |
| --- | --- | --- |
| Song | 18 | Number of the song in the service, from 1. Only items of type `SONG` count |
| Slide | 19 | Number of the slide from part 1 |

- Channel 1. The song cue comes before the first slide cue.
- The highest number is 127. A longer song cannot be cued by number to its end, so warn about it.
- When the arrangement changes, the numbers change and the cues have to be made again.
- If Playback plays a part again and sends the same numbers, NT Show moves to the next planned repeat when the same part follows directly, and otherwise goes back to the start of that part.

## 3. What is on the screen (NT Show → Church Planning)

`PUT /api/v1/services/{serviceId}/live`, scope `live:cue`, the request that exists today with two new optional fields:

| Field | Meaning |
| --- | --- |
| `itemId` | The order item of the service (exists today). No matching by title then |
| `sectionPosition` | **New.** `position` of the arrangement section that is on the screen, from 1 |
| `turn` | **New.** Which repeat of that section, from 1 to its `repeatCount`. Without `sectionPosition`: which time a part named `group` is played in the song, from 1 |
| `group` | The name of the part, always. With `sectionPosition` it is the label of that section, so the server sees when the arrangement was changed after the import |
| `presentation`, `text`, `slideIndex` | As today. `text` is empty on an empty slide. `slideIndex` counts from 0 |
| `bridge` | `NT Show` |

- With `sectionPosition` the server does not guess the section. `text` only says which lines of it are shown.
- `sectionPosition` is left out when NT Show cannot tell the place, for example when the arrangement has no sections or the song was changed by hand. Then `group` and `turn` say where the song is.
- Church Planning works out "Chorus, 2 of 4" and what comes next from its own arrangement.
- NT Show sends every change at once, one request at a time and at most one in 1.1 seconds (only the last slide counts when somebody goes through them quickly). It repeats an unchanged place every 10 seconds. The limit is 60 requests a minute for a person; after a 429 it waits for `Retry-After`. When the screens are turned off or NT Show closes, it sends `DELETE`.
- An item without a song, or a cleared screen, is sent without `itemId`, `group` and `text`.
- `live:cue` is given to an administrator, a worship leader or a team leader who did not choose "Read only". Somebody who connected before has to connect again.
- Unknown fields must be ignored, so either side can be updated first.
