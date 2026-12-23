# What's new in NT Show

A short summary of what changes in each NT Show version. The same text goes into the GitHub release notes.

## Next version

- **Set up your screens in one place.** Press "Screens" at the top: for every screen choose the connected display it goes to and what it shows (background and video, slides, overlays). "Show display numbers" helps to tell the displays apart, and NT Show warns you when two screens are on the same display.
- **Stage screen modes.** "Add a stage screen" makes a screen for the musicians with a choice of modes: current text with the next slide below it in smaller letters, current text only, or the same picture as the main screen, including photos and videos. Your own stage layouts are in the same list, and the mode can also be changed under the stage monitor on the right.
- **Switch the stage screen with a macro.** Press "Create a macro" next to a mode and drag the macro onto a slide. For example, the first slide of a song turns on the current and next text, and the first slide of a presentation shows the same picture on both screens.
- **Phone app: macros and screens.** The lightning button on the remote (or "Макросы, экраны" in the three-slide menu) runs macros and switches what the stage screen shows. It needs the new NT Show on the computer.
- **Phone app: only three slides.** A new button at the top of the remote fills the whole window with the previous, current and next slide, and the slides are the buttons: tap one to put it on the screen. After the last slide of a song comes the next song or picture of the service. Tap the current slide for the menu: hide the text, change the background, jump to any slide, edit the text. In a small split-screen window next to your notes they stand side by side as three tall blocks with large text; in a tall window they stand one under another. Pictures (PDF, PowerPoint, photos) get a large current slide on top and the previous and next one below it. The menu can swap this.
- **Phone app: choose what the remote shows.** Switch off what you don't need (for example, the list of all slides), show the previous and next slide as big pictures, and add buttons: previous or next song, clear background, clear overlays, clear all.
- **Phone app: a background goes on the screen right away.** Tap a picture or a video in the "+" window and it is on the screen at once. Switch to "В служение" (To the service) to add it to the end of the service as before. The remote now also shows the background that is really on the screen.
- **Phone app: the clear button also removes the background.** The first tap hides the text, the second one the picture or video behind it. The app version is now shown in the remote settings and on the connection screen.
- **Phone app on tablets.** The app turns with the tablet and works in split screen.
- **Macros are on the right side of the main screen.** A new "Macros" section above the stage monitor runs a macro with one click, and "+" creates a new one. Drag a macro onto a slide and it runs every time that slide is shown. (They used to be called "Actions" and were hidden in the "Functions" tab.)
- **Music in macros.** Add "Start music" to a macro or straight to a slide and choose an audio file. If the slide is shown again, the music keeps playing instead of pausing. You can still drag an audio file directly onto a slide.
- **Edit all slides at once.** A new button in the editor, "Edit all slides at once", selects every slide of the song (Ctrl+A or Cmd+A in the slide list does the same). A bar above the settings shows how many slides will change. Font, size, auto size, line spacing, position, background, filters and the Reset button now work on all the selected slides, and one Undo takes the whole change back. Moving or resizing a text box with the mouse or the arrow keys does the same on all of them too. Position and size become the same on every selected slide, even if the slides were set up differently before. Locked slides are not changed.
- **Favorite fonts.** Click the star next to a font in the font list to mark it as a favorite. Favorites are always at the top of the list, both when editing slides and in the theme settings.
- **What the last sync changed.** NT Cloud settings have a new "Last sync" card: how many changes, records (songs, playlists, folders) and files came in from other computers and how many went out from this one, shown separately for the moment of connecting and for the time after. A short version of the same is in the tooltip of the NT Cloud button in the top bar. Works on Mac, Windows and Linux.
- **One question for several files in the Telegram bot.** Send the bot several pictures, videos or audio files at once (for example, 10 photos) and it asks once instead of once per file: put them all into one playlist in the same order, all into the cloud media library, or choose a place for each file separately.
- **NT Show icon for AI agents.** Claude, ChatGPT and other AI apps now show the NT Show icon next to the NT Cloud connector instead of a blank placeholder. The sign-in page for an AI agent has the icon too.
- **Your own themes.** Set up a slide the way you like and press "Create a theme from this slide" in the editor's Theme tab (or right-click a slide): the font, text position, objects and background become a theme for any song. Your themes come first in the list.
- **Themes are easy to edit.** Point at any theme and press the pencil to change its font, text position, number of objects and background. The editor now shows which theme is open, lets you rename it, make a copy or use it in the song, and takes you back to the song with the changes already applied. Right-click a theme to rename, duplicate or delete it.
- **Shorter "AI agents" card.** The NT Cloud settings now show only the address and the connection code. Press the question mark next to the title to see how to connect an agent.

## 0.1.2 — December 21, 2026

- **Android app.** The same remote as on iPhone: slides, the service order, adding songs and editing lyrics. The Android Back button closes the open window. Install it from the APK file on the Releases page.
- **Sync when only the letter case of a name changes.** If a song is renamed by changing only upper and lower case letters (for example, "my song" → "My Song"), other computers no longer lose the new name and the edits. This used to break on Linux and on case-sensitive Mac disks.
- **The cloud no longer "argues" about group names.** Two computers with different interface languages (for example, Russian and English) no longer rename "Куплет" ↔ "Verse" back and forth in the same song. Standard groups are stored the same way in the cloud, and each computer shows their name and color in its own language. If two devices still start flipping a song back and forth, the cloud stops it. Update NT Show on all computers.
- **Telegram bot for NT Cloud.** Send the bot a picture, video, audio or song lyrics: it asks where to add it (to a playlist, to the cloud media library or as a new song), and it shows up on the church's computers. The bot connects with an "Invite editor" code and appears in the device list, where you can also disconnect it. Files up to 20 MB.
- **The Telegram bot accepts .pro, PowerPoint and PDF.** Send the bot a ProPresenter song (.pro), a playlist (.proPlaylist), a PowerPoint presentation (.pptx) or a PDF and pick a playlist. Any church computer connected to the cloud imports the file in NT Show (just like "File → Import"), the song goes to the end of the chosen playlist, and the bot reports the result. If all computers are off, the file waits until NT Show is opened. For PDF and PowerPoint, uploading pictures and videos to the cloud must be turned on on that computer.
- **Connect an AI agent in two steps.** NT Cloud settings have a new "AI agents" card: the address for Claude, ChatGPT and other MCP-capable apps, and a "Code for an AI agent" button (single use, valid for one day). The agent can now add pictures, videos and audio from a link on its own and sees all media files in the cloud, even those not yet in any playlist.
- **Large videos in the cloud.** Videos up to 90 MB from an AI agent and up to 20 MB from the Telegram bot upload reliably, even on the free Cloudflare plan: the cloud no longer holds the whole file in memory and no longer hits the CPU limit.
- **Security.** Song lyrics, notes and chords coming from the cloud, from files or from an AI agent can no longer run code in the app: dangerous HTML is stripped. The phone remote password can no longer be brute-forced: after 5 wrong attempts, sign-in is locked for a minute.
- **NT Cloud security.** A disconnected device loses access immediately, not after it reconnects; a role change also takes effect immediately. Invite codes can no longer be brute-forced: after 10 wrong codes from one address, sign-in is locked for 15 minutes. The AI agent sign-in window shows which site will get access.
- **False "New version available".** The Mac app no longer mistakes an Android app release for its own new version.

## 0.1.1 — December 18, 2026

- **iPhone app.** NT Show now works with a remote on your phone: switch slides, reorder songs in the service, add songs and edit lyrics right from your iPhone. The phone finds the Mac on the same Wi‑Fi network by itself. The app is in TestFlight testing for now.
- **Live lyric edits.** If song lyrics are edited from the phone, the new text appears on screen right away, without changing the slide.
- **Mac name in the list.** The phone shows the Mac under its real name, for example "Andrei's Laptop".
- **New logo**: a fan of slides.

## 0.1.0 — December 18, 2026

The first test version of NT Show for macOS.
