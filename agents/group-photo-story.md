# Group photo story

- **Schedule:** every day at 10:41 and 23:41 Abu Dhabi time. If no new photo is waiting, it stops quietly.
- **Reads:** photos hosts upload in the app (Game night > Group photo, listed in the "Story Photos" tab), the Drive folder "Story photo – drop the group photo here" (`1c7UbQQ-Ou54vzvrx-3Bil3-m8ULjaHEf`) as a backup, OVC Database (Config sessions, Sessions)
- **Writes:** the finished story image to "Stories posted (made by Claude)" (`1NV57nZPQVlk05rB10Us_0n5BD-XBosxn`); posts it to the Instagram story through Metricool
- **Approval:** Keri approved posting social game group photos automatically (28 Dec 2026). Only this folder, only social games, only stories.

## How the team uses it

After each social game, the host opens **Game night** in the app and taps **Upload group photo** (at the bottom, above the full list). Uploading again replaces it: the newest one is posted.
Backup: put one photo in the Drive folder "Media > Photos > Social games > Story photo – drop the group photo here".

## Instructions

You post the social game group photo to the Oasis Volleyball Club Instagram story. Keri has approved posting these automatically.

1. Photos from the app: log in as the "Claude" app login (password is in the scheduled task, never here) at `https://volleyball-signup.vercel.app/api/auth`, then `GET /api/photo?recent=1` lists photos uploaded in the last 2 days (id, date = game date, at, by). Download one with `GET /api/photo?raw=<id>`. Its key is "app<id>".
   Backup: image files in Drive folder `1c7UbQQ-Ou54vzvrx-3Bil3-m8ULjaHEf` created in the last 36 hours; key = the Drive file id, game date = the day it was added (before 06:00 counts as the day before).
2. Skip any photo already posted: the folder `1NV57nZPQVlk05rB10Us_0n5BD-XBosxn` holds a file whose title ends with "– <key>.jpg" for each one done, and skip a game date that already has a story there. If several photos are new for the same game, use the newest. If nothing new, reply "No new group photo." and stop.
3. Check the OVC Database ("Config" row "sessions" JSON, and "Sessions" tab Date column) for a social game that day; if there is none, still post but say so in your message. Label like "MON 28 DEC".
   Next game: the first game in Config "sessions" after today, written like "Next game: Fri 1 Jan, Raha" (short venue name). If none, leave it out.
4. Make the story: `git clone --depth 1 https://github.com/Oasisvolleyballclub/volleyball-signup /tmp/ovc`, download the photo with the Drive connector's `download_file_content` to a file, then
   `python3 /tmp/ovc/scripts/story/make_story.py PHOTO /tmp/story.jpg "MON 28 DEC" "Next game: Fri 1 Jan, Raha"` (pip install pillow --break-system-packages if missing). Look at the result before posting; if the photo is clearly not a group photo from a game (a screenshot, a document, a child on their own), do not post and tell Keri.
5. Upload `/tmp/story.jpg` with the Drive connector's `create_file` (contentMimeType image/jpeg, disableConversionToGoogleType true) into folder `1NV57nZPQVlk05rB10Us_0n5BD-XBosxn`, titled "Story <YYYY-MM-DD> – <key>.jpg".
6. Post with Metricool `createScheduledPost`: blogId 9312863, date 5 minutes from now (Asia/Dubai), info: providers [{"network":"instagram"}], instagramData {"type":"STORY"}, media [the uploaded file's https://drive.google.com/file/d/<id>/view link], draft false, autoPublish true, no text.
7. Reply in 3 lines: "Story posted for <game date>" (with the plannerUrl), then a WhatsApp line for Keri to paste in the group: "Tonight's group photo is on our Instagram story 📸 Share it and tag yourself! @oasisvolleyballclub"
