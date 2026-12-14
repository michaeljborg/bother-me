# Bother Me 🔴
> One big red button. Press it, and the other person's phone buzzes. No message, no cooldown, just pure, concentrated bother.

<p align="center">
  <img src="docs/demo.gif" alt="Demo: pressing the button on one phone, and the notifications stacking up on the other" width="560">
</p>



## ✨ What It Does
* **One button, one buzz.** Every press sends a push notification to the other phone with a random message like *"Look at your phone. Yes, you."*
* **Works both ways.** Each phone has its own Home Screen app with a button that bothers the other.
* **Leaderboard with no database.** Tap the trophy to see who's bothered whom more. Each phone keeps its own total and sends it along with every bother, and the other phone's service worker saves it.


## 🚀 Make It Yours
Fork it, deploy it, and put in your own two names and picture. Nothing personal lives in the code.

There are two people: the **owner**, who deploys the app and uses `/setup.html`, and the **partner**, who uses `/`.

1. **Fork and deploy** the repo to [Vercel](https://vercel.com). There's no build step. `public/` is static and `api/` holds serverless functions.
2. **Connect a Blob store** for the picture: in the Vercel dashboard go to Storage → Create → Blob (public), and connect it to the project. Or use the CLI:
   ```sh
   vercel blob create-store bother-me-picture --access public --yes
   ```
3. **Generate keys and a passcode:**
   ```sh
   npx web-push generate-vapid-keys
   node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))"
   ```
4. **Set the environment variables** in Vercel (see the table below), including both names, then redeploy.
5. **Install it on both iPhones.** In Safari, open the page and tap Share, then **Add to Home Screen**. The partner uses `/`. The owner uses `/setup.html`, which installs as a separate app named after the partner, so notifications read "from Alex".
6. **Turn on notifications.** In each app, tap the 🔔, then **Turn on notifications**, and copy the code. Save the codes as `OWNER_SUBSCRIPTION` and `PARTNER_SUBSCRIPTION`, then redeploy.
7. **Add your picture.** Tap the 🔔, then **Change picture**. It shows up under the button on both phones. A PNG with a transparent background looks best. Without a picture, the button just sits in the middle.
8. **Share the passcode the lazy way** by sending `https://your-app.vercel.app/#code=YOURPASSCODE`. Opening it saves the passcode on the phone and hides it from the address bar.

To run it locally, use `npm install` and then `vercel dev`.

<details>
<summary><b>Environment variables</b></summary>

| Name | What it is |
|---|---|
| `OWNER_NAME` | The owner's first name, shown on the partner's button ("Bother Sam") and the leaderboard |
| `PARTNER_NAME` | The partner's first name, shown on the owner's button and used as the owner's app name |
| `VAPID_PUBLIC_KEY` | Public key for web push |
| `VAPID_PRIVATE_KEY` | Private key for web push |
| `OWNER_SUBSCRIPTION` | Notification code from the `/setup.html` app |
| `PARTNER_SUBSCRIPTION` | Notification code from the `/` app |
| `BOTHER_PASSCODE` | Passcode needed to send a bother or change the picture |
| `BLOB_READ_WRITE_TOKEN` | Added automatically when you connect the Blob store |
| `CONTACT_EMAIL` | Optional. A contact address for the push service |

Variables only take effect on the next deploy.
</details>

<details>
<summary><b>How it's put together</b></summary>

| File | What it does |
|---|---|
| `public/index.html` | The partner's page: passcode form, then the button. |
| `public/setup.html` | The owner's page, installed as its own Home Screen app. |
| `public/app.js`, `app.css` | Shared by both pages: the button, sounds, leaderboard, notification and picture settings, and the milestone show. |
| `public/sw.js` | Service worker. Shows the notification, saves the other person's leaderboard total and reports deliveries. |
| `api/bother.js` | Checks the passcode, then sends the push to the other phone at high urgency. |
| `api/seen.js` | Logs when a push arrives or is tapped, so lost notifications can be tracked down. |
| `api/config.js` | Gives the pages the two names. |
| `api/picture.js` | Serves, uploads and removes the picture, kept in Vercel Blob. |
| `api/manifest.js` | The owner app's manifest, named after the partner (served at `/manifest-setup.json`). |
| `api/key.js` | Gives the page the public VAPID key. |
</details>

<details>
<summary><b>Debugging a bother that didn't arrive</b></summary>

Every send gets a short id, and the Vercel logs show how far it got:

- `[bother] sent id=… apple=201`: Apple accepted the push.
- `[bother] FAILED id=…`: Apple refused it. A 404 or 410 means the subscription expired, so that phone needs to send a new code.
- `[seen] arrived id=…`: the phone received the push and showed the notification.
- `[seen] tapped id=…`: someone tapped it.

A `sent` with no `arrived` means the push is stuck between Apple and the phone. An `arrived` that nobody saw means iOS hid it (Focus or Scheduled Summary).

```sh
vercel logs --project bother-me --since 1h --query "bother OR seen"
```
</details>

## 🛠️ Built With
* Vanilla HTML, CSS and JavaScript, with no framework and no build step
* [Web Push](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) with VAPID keys through [`web-push`](https://github.com/web-push-libs/web-push)
* Installable PWAs with service workers (iOS 16.4+ supports web push on the Home Screen)
* Web Audio API for every sound effect, and Canvas for the confetti
* IndexedDB and localStorage for a leaderboard without a database
* [Vercel](https://vercel.com) serverless functions, with deploys on every push, and Vercel Blob for the picture

## 🚧 Future Ideas / Known Quirks
* [ ] **Mood bothers:** long-press for ❤️ miss you, 🍕 hungry or 😴 sleepy, each with its own notification.
* [ ] **Combo messages:** mash ten times in a row and the notification escalates.
* [ ] **Streaks:** 🔥 days in a row you've both bothered each other.
* [ ] **Home Screen widget** showing who's winning, using Scriptable and a Shortcuts button.
* [ ] Tell the other phone when someone hits a milestone.
* *Note: the leaderboard runs on the honor system. Each phone reports its own total, and reinstalling the app resets it to 0.*
* *Note: iOS sometimes expires push subscriptions. When bothers stop arriving, that phone sends a new code.*
* *Note: built for exactly two people. A third person would need a database, and that would ruin the fun.*
