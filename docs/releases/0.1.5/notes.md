- **Macros are easier to set up.** Choosing a function for a macro or a slide now opens a window with groups: Popular, Stage screen, Songs and slides, Video and pictures, Music and sound, Timers, Light and others. A search finds a function in any group. "+" in the "Macros" section opens this window right away and names the macro for you. When there are seven macros or more, the section sorts them by what they control (or by your own tags) and has a search; the pencil next to a macro opens its settings.

  ![Macros are easier](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/macros-and-stage.jpg)

- **Choose what the stage screen shows with every song and presentation.** Right-click a song, presentation, PDF, picture or video in the service list and open "On the stage screen": "Current and next text" for songs, "Same as the main screen" for presentations. The stage switches by itself when the item goes on the screen. Select several items to set them at once. A small icon in the list marks the items that switch the stage. Songs remember the choice for the next services. To switch on one slide only, right-click the slide: the stage modes are now in "Quick actions".
- **New functions for macros.** Show a picture or video behind the text (with or without sound, once or repeated), turn the sound or repeat of the video on or off, go to a moment of the video, change the volume smoothly, pause or continue the music, pause or stop one timer, add time to a timer, and return the stage screen to its previous mode.
- **Playlists and their content side by side.** The list of playlists on the left is now a compact tree of folders, and the content of the open playlist is right below it, so you can switch between services without going back. Above the content you see the number of items and how long the videos and music take. Each item is one line: its name and arrangement, and on the right its key and category, or its length. Headings are solid bars in their own color. A filter at the bottom finds an item in a long playlist. Drag the line between the two parts to give one of them more room.

  ![Playlists and their content](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/playlists-and-music.jpg)

- **Music without an extra window.** The panel in the lower right corner now has a flat row of tabs, and the open one is blue. The "Music" tab lists your music playlists, recent files and folders, with the length of every song: click a song to play it. The panel is a little taller than before, and you can still drag its top edge.
- **A stricter look.** Buttons, fields, slides and windows have almost square corners, and lists are tighter, so more fits on the screen.
- **Colors that are easier on the eyes.** Panels are a soft graphite instead of almost black, and each layer is a little lighter than the one below it, so you see at once where one part of the window ends and the next begins. The blue is calmer and marks only what is chosen or turned on; other icons are gray. Colors of verses, choruses and playlist headings keep their hue but are equally bright, and their white text is easy to read. The colors on the real screens do not change. If you picked another theme or changed the colors yourself, your choice stays.

  ![Colors that are easier](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/new-colors.jpg)

- **See what is on the screen at a glance.** The song or file that is on the screen has a red bar at the start of its row in the library and in the playlist, also when you open another one. The "Clear" buttons get a red line while their layer is on the screen. Selected rows look the same in all lists, and buttons light up under the mouse.
- **Update NT Show without the website.** When a new version is out, a blue "Download update" button appears at the top of the window. Press it and keep working: the button shows the progress and then turns into "Restart to update". NT Show saves everything, closes, installs the new version and opens again. If the screens are on, it warns you first. If you don't have time, the update installs when you close NT Show. What's new is in Settings → Other → "Look for updates", where you can also turn on automatic downloads. Works on Mac, Windows and Linux (AppImage and .deb, the .deb asks for your password). This version still has to be installed by hand, the next ones update from inside the app.

  ![Update NT Show without](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/in-app-update.png)

- **Claude can add big videos.** Through the NT Cloud connector, an AI assistant can now add pictures, videos and sounds up to 1 GB (it was 90 MB). Give it a link to the file, and a Google Drive link works too if the file is open to anyone with the link. If the assistant can run commands on the computer that has the file, it can also send the file directly, without a link.
- **AI agents can make a countdown.** Ask Claude or another AI agent connected to NT Cloud for "a 10 minute countdown before the service" or "a countdown to 10:30", with your own text and a background from the cloud. The slide goes into the service playlist. A countdown of minutes starts when you show the slide, a countdown to a time of day follows the computer's clock, and at zero NT Show can go to the next song by itself. The countdown also works when you start it from the phone or with a macro.

  ![AI agents can make a countdown](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/countdown.png)

- **AI agents can import PowerPoint.** Ask Claude or another agent connected to NT Cloud to add a .pptx presentation, and it becomes slides with text you can edit, not pictures. Fonts, colors, pictures and notes stay, and the presentation can go straight into a playlist. A computer with NT Show open does the import. If none is on, it starts when NT Show is opened, and the agent can check how it went.

  ![AI agents can import PowerPoint](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/powerpoint-import.jpg)

- **Songs and services from Church Planning.** Connect once in Settings → Connection and sign in in the browser. The services of the next 4 weeks become playlists, with the songs in order, the arrangement planned for each service, its repeats and the chords. To add single songs, press "Files" and choose Church Planning. NT Show updates at startup or when you press "Update now". A song that is already in NT Show is not copied, and NT Show asks before it replaces your version. A song on the screen is never changed during an update.

  ![Songs and services from Church](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/church-planning-service.jpg)

- **Musicians see the right place of the song in Stage Mode.** While the screens are on, NT Show tells Church Planning which song, which part and which repeat is on the screen, for example the second time of the chorus. No extra program or open browser page is needed. Changes go out at once, and Stage Mode stops following when you turn the screens off or close NT Show. If you connected Church Planning before, disconnect and connect again in Settings → Connection. You can turn it off there too.
- **Songs from Church Planning follow the arrangement slide by slide.** Intros and instrumental parts are now empty slides of their own, so the slide numbers match the plan, and the words are found even when the arrangement says "Verse 2" and the chart says "Verse II". An update keeps the lights, actions and stage mode you have set for the song.

  ![Songs from Church Planning follow](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/church-planning-arrangement.jpg)

- **Use the songs you already have.** NT Show recognizes a song from Church Planning in your library even with a number in front of the title or other punctuation. If the title is different, right-click the song in the playlist and choose "Link to another show": the choice is used in all services, with the arrangement that is the closest to the plan.
- **Take over from the multitrack at any moment.** The new "Manual" button under the main preview makes NT Show ignore the slides that the multitrack player sends, so you can change them yourself; press it again to follow the player from its next signal. Next to it you always see where you are in the song: "Chorus 2/4 → Bridge". When the player repeats a part and sends the same numbers again, NT Show goes on to the next planned repeat.

  ![Take over from](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/song-part-manual.jpg)

- **Musicians see what comes next.** The new stage mode "Text and the part of the song" shows the words, the next slide, and a line such as "Chorus 2/4 → Bridge". You can add this line to your own stage layout too: "Slide tracker", type "Part of the song and the next one".
- **The lights follow the song.** Choose a Lightkey scene for the verse, the chorus, the bridge and other parts once (the gear in the "Light" section → "Scenes that start by themselves"), and it starts when that part goes on the screen, in every song. There are also scenes for presentations and the Bible, for videos and for an empty screen, for example during prayer. A light action on the slide itself is stronger. A scene you press stays until the next part, and "Lights by hand" stops the slides from changing the lights at all. It works only while the screens are on.

  ![The lights follow](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/lights-follow-song.jpg)

- **"Ready for the service?"** The new check mark above the content of a playlist looks at everything at once: songs without words, songs that differ from the arrangement in Church Planning, slides that a multitrack player cannot call, the screens, the MIDI connection and its last signal, Lightkey, and Stage Mode. Click a song in the list to open it.

  ![Ready for the service?](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/service-check.jpg)

- **Song numbers for multitracks count only songs.** Pictures, videos and presentations no longer shift the numbers that a multitrack player sends. If you have already set up MIDI from multitrack, your numbers stay as they were; change it in Settings → Connection → MIDI from multitrack, "What has a number".
- **No more black bars around photos and videos.** Open "Screens" at the top and turn on "Black bars: fill with a blurred picture" for the screen you want. When a photo or video has other proportions than the screen, a soft, blurred copy of it fills the empty edges in the same colors. With a video the edges move together with it. The photo or video itself is not cut or stretched, and files that already fit the screen look as before. It is off until you turn it on. The strength of the blur is in the screen's style (Settings → Styles → Media fit), and one file can have its own choice in its settings under "Fit". If you already used "Blur fill", it is now brighter and softer.

  ![No more black bars](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/blurred-edges.jpg)

- **Iskra, a little anime girl who wants your mouse.** She is the sound girl of the team: mint pigtails, big headphones and a warm navy jacket. Turn on "Anime girl chases the mouse" in Settings → General. She runs after the pointer, grabs it and pulls with all her strength, but the pointer stays where it is. After a few tries she falls asleep until you move the mouse. When you change the slide, she drags the new one over the old one by hand in the preview on the right. The real screens change right away as always, and when you go through slides quickly she stays out of the way. She is only in the NT Show window, never on the screens, and clicks go right through her. It is off until you turn it on.

  ![Iskra](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/anime-girl.gif)

- **Slide transitions work in imported presentations.** The transition button under the main preview seemed to do nothing in presentations from PowerPoint, because every imported slide was saved with "no transition", and that was stronger than your choice. The window now has two tabs: "This presentation" sets the transition for all slides of the open presentation, and "Everywhere" sets the common one. If a presentation has its own transitions, NT Show opens the first tab and tells you when the slides differ. Presentations you have already imported can be fixed the same way, and Ctrl+Z (Cmd+Z) takes the choice back. To change only some slides, select them, right-click and choose "Transition".

  ![Slide transitions work](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/transitions.jpg)

- **PowerPoint and ProPresenter presentations look like the originals.** Text no longer disappears after an import from ProPresenter: the background picture used to cover it, and dark text could become white. Every word keeps its own font, size and color, and slides also keep their background color, shapes, rotation and picture position. In PowerPoint files, bullet lists, tables, shapes, SmartArt and light or heavy fonts are closer to the original. The slide transitions of the file come along too: a fade stays a fade, and a push keeps its direction. Effects that NT Show does not have become the closest one. Pictures inside .proBundle files are found as well. Slides with a picture copied from a web page are no longer black in the slide list, and lists keep their bullets and spacing. Text in Calibri, the usual PowerPoint font, keeps its look and size on computers without Microsoft Office. Import a presentation again to get the improvements. Videos placed on a slide, turned pictures and colored boxes are now also written when you export a .pro file, in the right order. Charts and animations of single elements are still not imported.

  ![PowerPoint and ProPresenter](https://raw.githubusercontent.com/akulebyakin/nt-show/main/docs/releases/0.1.5/presentation-import.jpg)


**Which file to download**

| Computer | File |
| --- | --- |
| Mac with Apple Silicon (M1 or newer) | `NTShow-arm64.dmg` |
| Windows 10 or 11, 64-bit | `NTShow-x64.exe` |
| Ubuntu or Debian, 64-bit | `NTShow-amd64.deb` |
| Other Linux, 64-bit | `NTShow-x86_64.AppImage` |

**Install.** On a Mac open the file, drag NT Show to Applications and start it. Intel Macs are not supported. On Windows the installer is not digitally signed yet: if SmartScreen appears, choose "More info" → "Run anyway". If you have an older version, replace it: your songs and settings stay.

NT Show is based on FreeShow (GPL-3.0).
