# Finora – setup guide

The app is plain HTML/CSS/JavaScript – no build step. You need two free things:
1. **GitHub Pages** to host the app (gives you a `https://…github.io/…` link)
2. **A Google Cloud "Client ID"** so the *Sign in with Google* button works

The code has no secrets in it (a Client ID is public by design), so the repository can be public or private.
Your financial data is never in the repository – it lives in each user's own Google Drive.

---

## 1. Put the app on GitHub Pages (≈5 min)

1. Create a new repository on GitHub, e.g. `my-money`.
2. Upload everything in this folder (keep the folder structure: `index.html`, `css/`, `js/`, `icons/`, …).
3. Repository → **Settings → Pages** → *Build and deployment* → Source: **Deploy from a branch** → Branch: `main`, folder `/ (root)` → **Save**.
4. After a minute your app is live at `https://YOUR-USERNAME.github.io/my-money/`.
   You can already open it and use **Try the demo**.

> GitHub Pages on a *private* repo needs a paid GitHub plan. A public repo is fine here – it only contains code.

## 2. Create the Google Client ID (≈10 min, once)

1. Go to <https://console.cloud.google.com/> and sign in with your Google account.
2. Top bar → project picker → **New project** → name it `Finora` → **Create**, then select it.
3. **APIs & Services → Library** → search and **Enable** both:
   - **Google Sheets API**
   - **Google Drive API**
4. **Google Auth Platform** (older UI: *APIs & Services → OAuth consent screen*) → **Get started**:
   - App name: `Finora`, support email: your email
   - Audience: **External**
   - Contact email: your email → **Create**
5. **Data access → Add or remove scopes** → tick `…/auth/drive.file` (and `openid`, `email`, `profile` if listed) → **Update → Save**.
   `drive.file` means the app can only touch the sheet it creates – nothing else in anyone's Drive.
6. **Audience → Test users → Add users** → add your own Gmail (and friends who will test).
7. **Clients → Create client** → Application type **Web application** → name `Finora web`
   - **Authorized JavaScript origins** → add
     - `https://YOUR-USERNAME.github.io`
     - `http://localhost:8000` (only if you also test on your computer)
   - (No redirect URIs needed) → **Create**
8. Copy the **Client ID** (looks like `123456-abc….apps.googleusercontent.com`).
9. Open `js/config.js` in your repository, paste it:
   ```js
   export const GOOGLE_CLIENT_ID = '123456-abc….apps.googleusercontent.com';
   ```
   Commit. In a minute the **Sign in with Google** button becomes active.

### Stop the weekly re-login
While the project is in **Testing**, Google makes you approve again every 7 days.
When you're happy: **Google Auth Platform → Audience → Publish app**. Because the app only uses the
narrow `drive.file` permission, no Google security review is required. Friends will see a
"Google hasn't verified this app" notice until you complete the free brand verification – they can tap
*Advanced → Continue*.

## 3. Install on your phone

- **Android (Chrome):** open your github.io link → ⋮ menu → **Install app** / **Add to Home screen**.
- **iPhone (Safari):** open the link → Share → **Add to Home Screen**.

It opens full-screen with its own icon, works offline, and saves to your sheet when you're back online.

## 4. What happens on first sign-in

1. You tap **Sign in with Google** and approve.
2. The app looks for its sheet in your Drive. If none exists, it creates **"Finora – Data"** with
   these tabs: Transactions, Accounts, Assets, Liabilities, Goals, Recurring, Budgets, Snapshots, SipPlan,
   Categories, Rules, Settings.
3. Every add / edit / delete is written to that sheet live. On another phone, sign in with the same
   Google account and the app finds the same sheet.

**Please don't rename the first row (column headers) of any tab** – the app uses them to read the data.
You *can* open the sheet and look at or fix values.

## 5. Testing on your computer (optional)

```bash
cd my-money
python3 -m http.server 8000
# open http://localhost:8000
```


## Authorized redirect URI (needed from version 0.4)

Sign-in now happens inside the app window (no separate Chrome pop-up). In Google Cloud →
**Google Auth Platform → Clients → your Web client**, under **Authorized redirect URIs**, add exactly:

    https://lokesh-it23.github.io/my-money/

Keep the JavaScript origin `https://lokesh-it23.github.io` as well, then click **Save**.
