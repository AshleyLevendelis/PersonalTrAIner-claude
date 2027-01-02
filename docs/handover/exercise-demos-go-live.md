# Exercise clips: going live (2 Jan 2027)

The app code is on the site once `claude/demos` is merged. Until the steps below are done nothing looks wrong: How to simply has no clip,
only the YouTube button. The clips never go in this repository (it is public and their licence forbids it).

About five minutes. Both production steps ask you to type `yes-production`, so they are yours to run, in a normal terminal (PowerShell is fine).

1. **Unzip the clips** into any folder, for example `C:\Users\<you>\Downloads\clips`, NOT inside the app's project folder. A folder inside a
   folder is fine.
2. **Get the latest code**: in the project folder, `git checkout main` then `git pull`.
3. **The database step**: `npm run db:push-both`. It does TEST, then asks for `yes-production`. It must list
   `20270102150000_exercise_demos_bucket.sql` (or say up to date, if the automatic deploy already ran it).
4. **Send the clips to the live app**:

   ```
   npm run demos:upload:prod -- "C:\Users\<you>\Downloads\clips"
   ```

   Type `yes-production`. **It worked only if the last lines say** `436 of 436 files are in the bucket on PRODUCTION.` If it says fewer, run the
   same line again: it sends only what is missing. (436, not 432: each clip goes up under our name for the exercise, and some serve two.)
5. **Prove it on the phone**: close the app fully and open it again. Exercise, a lift's ⋮, "About this exercise": the clip plays at the top of
   How to, the YouTube button under it.
6. **Before the gym**: open the Exercise tab on Wi-Fi and leave it open for a minute. This week's clips save themselves (about 3 MB). To check,
   turn on aeroplane mode and open one.

If it stops:

- "There is no exercise-demos bucket": step 3 has not reached that project.
- "Could not get a working key": run `npx supabase login`, then step 4 again.
- "files the app needs are not in": the folder is not the whole set.

The phone app needs a new build to have this; the website does not. To try TEST first: `npm run demos:upload -- "<folder>"`.
The coach's knowledge that How to has a clip needs the `chat-gemini` deploy; nothing waits on it.

## Prompt for the local Claude Code (steps 1 and 2, and reading the result)

```
Goal: put the exercise demonstration clips live in the Personal TrAIner app today. The code is merged to main. The clips are licensed files I
bought: they must NEVER be committed or copied into this repository, which is public. Read docs/handover/exercise-demos-go-live.md first.
1. Run git checkout main and git pull. Check that scripts/demos-upload.mjs and supabase/migrations/20270102150000_exercise_demos_bucket.sql
   exist; if not, stop and tell me: the merge has not happened.
2. Find the folder I unzipped the clips into (ask me if you cannot see it in Downloads). It should hold 432 files, .mp4 and .webp, and it must
   be outside this project. Give me its full path.
3. You cannot run the next two, they need me to type a phrase. Print them for me with the real path filled in:
     npm run db:push-both
     npm run demos:upload:prod -- "<the folder>"
4. When I paste what they said, check it: done means "436 of 436 files are in the bucket on PRODUCTION". Anything less is not done; running
   the second line again sends only what is missing. Then run git status and confirm no .mp4 or .webp is listed.
```
