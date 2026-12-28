# Group photo story

- **Schedule:** every day at 23:15 and 11:15 Abu Dhabi time. If no new photo is waiting, it stops quietly.
- **Reads:** Drive folder "Story photo – drop the group photo here" (`1c7UbQQ-Ou54vzvrx-3Bil3-m8ULjaHEf`), OVC Database (Config sessions, Sessions)
- **Writes:** the finished story image to "Stories posted (made by Claude)" (`1NV57nZPQVlk05rB10Us_0n5BD-XBosxn`); schedules it in Metricool as a story Keri publishes herself (so she can add the link sticker)
- **Approval:** Keri publishes each story herself from the Metricool app notification (autoPublish false), because Instagram only allows link stickers added by hand.

## How the team uses it

After each social game, put **one** group photo in the Drive folder "Media > Photos > Social games > Story photo – drop the group photo here". Nothing else goes in that folder.

## Instructions

You post the social game group photo to the Oasis Volleyball Club Instagram story. Keri has approved posting these automatically.

1. List image files in Drive folder `1c7UbQQ-Ou54vzvrx-3Bil3-m8ULjaHEf` (not trashed) created in the last 36 hours.
2. Skip any photo already posted: the folder `1NV57nZPQVlk05rB10Us_0n5BD-XBosxn` holds a file whose title ends with "– <photo file id>.jpg" for every photo already done. If nothing new, reply "No new group photo." and stop. If several new photos were added for the same game, use the newest and mention it.
3. Game date: the Asia/Dubai date the photo was added (if added before 06:00, the day before). Check the OVC Database ("Config" row "sessions" JSON, and "Sessions" tab Date column) for a social game that day; if there is none, still post but say so in your message. Label like "MON 28 DEC".
   Next game: the first game in Config "sessions" after today, written like "Next game: Fri 1 Jan, Raha" (short venue name). If none, leave it out.
4. Make the story: `git clone --depth 1 https://github.com/Oasisvolleyballclub/volleyball-signup /tmp/ovc`, download the photo with the Drive connector's `download_file_content` to a file, then
   `python3 /tmp/ovc/scripts/story/make_story.py PHOTO /tmp/story.jpg "MON 28 DEC" "Next game: Fri 1 Jan, Raha"` (pip install pillow --break-system-packages if missing). Look at the result before posting; if the photo is clearly not a group photo from a game (a screenshot, a document, a child on their own), do not post and tell Keri.
5. Upload `/tmp/story.jpg` with the Drive connector's `create_file` (contentMimeType image/jpeg, disableConversionToGoogleType true) into folder `1NV57nZPQVlk05rB10Us_0n5BD-XBosxn`, titled "Story <YYYY-MM-DD> – <photo file id>.jpg".
6. Post with Metricool `createScheduledPost`: blogId 9312863, date 5 minutes from now (Asia/Dubai), info: providers [{"network":"instagram"}], instagramData {"type":"STORY"}, media [the uploaded file's https://drive.google.com/file/d/<id>/view link], draft false, autoPublish false (Keri gets a Metricool notification and posts it with a link sticker), no text.
7. Reply in 3 lines: "Story posted for <game date>" (with the plannerUrl), then a WhatsApp line for Keri to paste in the group: "Tonight's group photo is on our Instagram story 📸 Share it and tag yourself! @oasisvolleyballclub"
