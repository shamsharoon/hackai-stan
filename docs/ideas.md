# HackAI by Stan: hackathon ideas (arena synthesis, 2026-12-05)

Theme: reach people through those you already know. Not a simple connector app. Real-life angle.
Judging: works live 35%, fits the theme 30%, could keep going Monday 20%, simple and creative 15%.
No code here on purpose. Only work built after midnight Friday counts.

## Current pick (2026-12-05): "Your buyers are your bridge", a warm-intro tool for Stan creators

**What it is:** one AI-agent tool that Stan's assistant, Stanley, could call. During the weekend it's built as our own app plus an MCP server (a plug-in any AI assistant can use). We can't build inside Stan's product, so we don't use Stan's branding.

**Tool:** `find_warm_path({ goal, product, target? })`

| Goal | Who it finds to reach | Who the warm path goes through | What it drafts |
|---|---|---|---|
| `promote`: bigger creators promote my product | Larger creators in the same niche | Buyers who are creators, creators you've collabed with, shared podcasts | An ask to the middle person, with a commission offer |
| `partner`: a brand partners or sponsors | The brand's partnerships or marketing lead | Buyers who work at the brand, creators the brand already sponsored | An intro ask with the creator's numbers |
| `retail`: my physical product in stores | The owner or buyer at local shops (Toronto) | Buyers who work at or shop there, local creators the shop has featured | An ask for an intro, then a walk-in pitch |

**How it works:** the creator's network (Stan buyer list plus public collabs) gets mapped once by Autumn, then saved. At ask time, only the targets are looked up, then matched against the saved network.

**Demo:** one demo creator mapped ahead of time. Attendees "buy" a free product on Saturday and opt in to being buyers. Live on stage: run all 3 goals, with one fast lookup each.

## Update 2026-12-05: new lead, "Built With" (replaces "I Know a Guy")

Why the switch: a chat export only helps if your chats happen to mention jobs. We needed data that exists for everyone in the room.

**Test run on Autumn (autumn.ai, a people-research API), researching Shams:**
- Found 15 real connections, each with a source link. Shams checked them: all real, mostly right.
- Most came from Devpost hackathon teams and GitHub co-contributors, plus each person's current job (Shopify, Notion, Vercel, Meta, CIBC).
- Took 215 seconds and 111 credits (about $1.10) for one person. Too slow and costly to run live for everyone.

**Idea:** the people you've built with are your warm network. Type a company or a person, and get the teammate who can get you there, the project you built together as proof, and a draft ask.

**Data plan:**
1. GitHub API (free) for who has contributed to the same repos. Devpost project pages for hackathon teammates.
2. Autumn only fills in where each person works now. Run it ahead of time, then cache the results.
3. On stage, people join with their GitHub handle, so the map grows instantly with no slow lookups.

**Demo:** the judges name a company. The path appears: "Ask Jonathan, your CutOS teammate (HackHive 2026), now at Notion [source]."

**Open questions:** reading Devpost pages directly (it has no official API), Autumn credits for the weekend, and whether the brief's event guest-list example becomes "paste a guest list, see who here you've built with."

## Earlier pick: "I Know a Guy", with a "Pass it on" relay as the fallback

**Pitch:** Your group chats already know who knows whom. Drop in a chat export and ask "who can get me to X?" You get the friend, the exact message that proves it, and a text ready to send. If nobody in your chats has a path, it starts a relay: friends pass your ask along, each one adding a line vouching for you.

**Why it wins:**
- It answers the hardest question every team faces, "where does the who-knows-whom data come from?", with a source nobody else will use. A WhatsApp export takes 30 seconds and needs no approval from anyone.
- It doesn't depend on 40 phones joining over event wifi. The room-graph idea (#2) does, and it's the organizers' own example, so expect 4 or 5 teams to build it.
- It has a memorable moment: a judge names any company, and on screen appears a real quote, like "my roommate interns at Shopify", with a date.

**How it works:**
1. Upload a WhatsApp chat export (.txt). The parser handles both the iPhone and Android line formats.
2. Your browser does a cheap first pass and keeps only messages that mention a job, a place, a club, or a person someone knows. Only those go to the AI. This makes the privacy promise true. (Graft from candidate 3.)
3. The AI turns each one into a fact: who said it, who it's about, the link (works at, runs, knows), the quote, and the date.
4. Search ranks paths by match, by how close you are to the friend, and by how recent the fact is. WhatsApp exports don't keep reply threads, so closeness is a guess from message order and timing.
5. Each result shows the friend, the proof quote, what you have in common, and a draft text in your own style.
6. **No path?** Press "Pass it on". Your ask goes by link to 2 or 3 friends. Each one either sends it to the target or passes it to someone closer, adding a one-line vouch. The AI rewrites the note for each new reader. The target sees a stack of real vouches instead of a cold DM. (Graft from candidate 3's Baton and candidate 2's Pass the Note.)

**3-minute demo:**
1. 0:00. "Everyone has thought: someone in one of my chats knows a guy. Which chat? Who?"
2. 0:15. Export a small chat live from a phone mirrored on screen. A counter shows messages read and facts found.
3. 0:40. Switch to your own chats, loaded on Saturday. "I want a co-op at Shopify." Three paths appear, each with its quote.
4. 1:30. A judge names any company or club. Type it live.
5. 2:00. Pick a target with no path. Press "Pass it on" and send it to 2 builders in the room. The projector shows the relay hopping and the vouch lines stacking. Show it on the projector, not as a phone buzz, because iPhone web push is unreliable.
6. 2:45. One privacy line, then the Monday story.

**36-hour plan:**
- Hours 0 to 4: Next.js and Supabase setup. WhatsApp parser for both formats, tested on 3 real exports. Deploy in hour 1.
- Hours 4 to 12: the in-browser filter, then AI fact extraction in parallel chunks.
- Hours 12 to 18: search (pgvector), ranking, result cards, draft text.
- Hours 18 to 26: "Pass it on": relay links, vouch lines, AI rewrite at each hop, a live chain view using Supabase Realtime.
- Hours 26 to 32: load your own chats, the live counter, the upload-by-QR flow.
- Hours 32 to 36: polish, rehearse 5 times, record a backup video.

**Monday:** Add more sources (Telegram's JSON export, Discord, iMessage on a Mac). Add event mode: paste a guest list and it checks every name against your chats. For Stan: a creator drops in their community chat and asks "who here knows someone at Gymshark?" Every relay shows the app to someone new, so it spreads on its own.

**Risks:**
- Other people's messages. Keep only the facts and one quote, delete the raw chat, show results only to the person who uploaded it, and never project a judge's private chat.
- The hackathon may run on Discord, not WhatsApp. Check on Friday night. Fallback: a pasted-text box and your own chats.
- A huge chat takes too long. Process big chats on Saturday. The live export on stage is a small chat. Time it on Saturday morning.

## Runners-up

| # | Idea | One line | Best for | Main catch |
|---|---|---|---|---|
| 2 | Walk Me Over (room graph) | Scan a QR code, tap who you know, and someone in the room walks you over to your target | Safest theme fit | The organizers' own example, so crowded. Needs 40+ people to join. |
| 3 | Fan Relay | A creator's buyers answer "I know someone there" for a venue, a brand, or a speaking slot | Best Stan and hiring fit | Can look like "a form plus a list". The ranking and the forwardable intro have to be the star. |
| 4 | Pass it on, on its own | The "six degrees" letter experiment as an app: friends relay your ask and vouch for you | Most creative, needs no data | Chains stall. The demo only works if the target is in the room. |
| 5 | Shared Bill | Read gig posters to map who has played together, then find the act that can get you into a venue | Most original niche (Toronto musicians and comedians) | Thin data for small acts. Load 5 to 10 venues ahead of time. |

## Fact-checks from the arena (don't repeat these mistakes)

- Hashed contacts can only match an exact email or phone. They can't match "anyone at Shopify". (Candidate 2's #1 got this wrong.)
- Web push on iPhone only works for web apps added to the home screen. A Twilio trial only texts verified numbers.
- Luma's public pages don't reliably show the guest list. Ask the host for the CSV.
- New Strava API apps are limited to one athlete until Strava reviews them. Reading Gmail is in Google's strictest access tier. Google Contacts allows up to 100 test users without app review.
- WhatsApp export: about 40,000 messages without media. No reply threading and no member list.

## Rejected

LinkedIn scraping (against their terms, and fragile on stage). Instagram or X follow graphs (exports take up to 48 hours). Face recognition (creepy, legal risk). Gmail relationship map (strictest access tier, and it only sees one person's data). Plain "request an intro" app (the brief rules it out). Matching strangers to strangers (off theme).
