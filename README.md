# Bother Me

One big button on each phone. When she presses hers, your phone gets a push notification; when you press yours, hers does. Every press sends one, with no cooldown.

Live at https://bother-me.vercel.app. Every push to `main` deploys automatically through Vercel's GitHub integration.

## Files

| File | What it does |
|---|---|
| `public/index.html` | Her page: the passcode form, then a button that bothers you. Manifest: `manifest.json`. |
| `public/setup.html` | Your page, installed as a separate Home Screen app called **Alex**: a button that bothers her. Manifest: `manifest-setup.json`. |
| `public/app.js`, `public/app.css` | Shared by both pages: the button, the passcode, and the notifications sheet behind the bell in the corner. |
| `public/sw.js` | Service worker. Shows the notification and reports to `/api/seen` when it arrives or is tapped. |
| `api/key.js` | Gives the page the public VAPID key. |
| `api/bother.js` | Checks the passcode, then sends the push to the other phone at high urgency. |
| `api/seen.js` | Writes a log line when your phone reports a push arrived or was tapped. |

## Environment variables (Vercel)

| Name | What it is |
|---|---|
| `VAPID_PUBLIC_KEY` | Public key for web push |
| `VAPID_PRIVATE_KEY` | Private key for web push |
| `MY_SUBSCRIPTION` | Your phone's notification code, copied from the bell in the Alex app |
| `HER_SUBSCRIPTION` | Her phone's notification code, which she sends you from the bell in her app |
| `BOTHER_PASSCODE` | The passcode she needs to send |
| `CONTACT_EMAIL` | Optional. A contact address for the push service |

Generate the VAPID keys once:

```sh
npx web-push generate-vapid-keys
```

Generate a long random passcode:

```sh
node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))"
```

Add or replace a variable from the CLI (`--force` overwrites an existing one):

```sh
vercel env add MY_SUBSCRIPTION production --sensitive --force < sub.json
```

Variables only take effect on the next deploy. After changing one, run `vercel deploy --prod` or push to `main`.

## Set up your phone (the one that gets bothered)

1. In Safari, open https://bother-me.vercel.app/setup.html and tap Share, then **Add to Home Screen**. It installs as its own app called **Alex**, so notifications read "from Alex".
2. Open the **Alex** icon. A Home Screen app has no address bar, which is why setup has its own page.
3. Tap **Turn on notifications**, then **Copy code**.
4. Save the code as `MY_SUBSCRIPTION` in Vercel, then redeploy.

Do these steps again when:

- **Pushes stop arriving**, or the logs show a 404 or 410: the subscription has expired.
- **You reinstall the app**, for example after renaming it. iOS saves an app's name when it's added and doesn't update it, and a reinstall creates a new subscription.

## Let her get bothered back

The first time she opens her app after the two-way update, it asks her to turn on notifications. She taps **Turn on notifications**, then **Send code**, and sends it to you in Messages. Later she can do the same from the bell in the top corner.

Save what she sends as `HER_SUBSCRIPTION` in Vercel, then redeploy. Until then, your button tells you she hasn't turned on notifications yet.

Your own app asks for the passcode once, the first time you open it after the update.

## Leaderboard

The trophy in the top-left corner shows how many bothers each of you has sent. There's no database: each phone keeps its own total, and every bother carries the sender's new total to the other phone, whose service worker saves it. Only bothers that go through count.

Reinstalling an app resets that phone's total to 0.

## Give her access: send her a link

Send her this link, with your passcode in place of `YOURCODE`:

```
https://bother-me.vercel.app/#code=YOURCODE
```

Opening the link saves the passcode on her phone and removes it from the address bar. After that she only sees the button and never types the passcode.

1. She opens the link in Safari. Other iPhone browsers can't add it to the Home Screen as an app.
2. She taps Share, then **Add to Home Screen**.
3. She opens the page from the icon and presses the button.

On iOS, a Home Screen app sometimes keeps its own storage separate from Safari. If the app asks for the passcode, she enters it once and it's remembered from then on.

If you change `BOTHER_PASSCODE`, her saved passcode stops working. The page then asks her for the new one, or you send her a new link.

Keep the link private: anyone who has it can bother you.

## Checking whether a bother arrived

Each send gets a short id, and the logs show where it got to:

- `[bother] sent id=… apple=201`: Apple accepted the push.
- `[bother] FAILED id=…`: Apple refused it. A 404 or 410 means the subscription expired, so redo phone setup.
- `[bother] rejected: wrong passcode`: someone tried to send with a wrong or missing passcode.
- `[seen] arrived id=…`: your phone received it and showed the notification.
- `[seen] tapped id=…`: you tapped it.

A `sent` line with no matching `arrived` line means the push is stuck between Apple and your phone. An `arrived` line for a notification you never saw means iOS hid it (Focus, Scheduled Summary).

Read them in the Vercel dashboard under Logs, or with `vercel logs --project bother-me --since 1h --query "bother OR seen"`. The Hobby plan keeps these lines for about an hour, so check soon after a test.

`/api/seen` has no passcode, so anyone could add `[seen]` lines. They can't send pushes through it.
