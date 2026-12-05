# Character Keeper

A React app for creating and tracking D&D 5e (2024) characters, with separate player accounts and a persistent SQLite backend.

## Run locally

Requires **Node.js 24+**. From this directory:

```sh
npm install
npm run dev
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

Open **http://127.0.0.1:5173**. Vite forwards API requests to the Express server on port 3001. Register an account to begin; no seeded accounts or passwords are included.

The development proxy preserves the browser-facing Host header so same-origin saves, archiving, and other mutations work through Vite. If upgrading from the old proxy configuration, stop and restart `npm run dev` to apply it. Leave `PUBLIC_ORIGIN` unset for local development, and open the address printed by Vite if port 5173 is already in use.

## Run with Docker on your local network

For a **Mac mini using OrbStack and Dockge**, follow the [Mac deployment guide](docs/mac-mini-dockge.md). It covers stack discovery, LAN access, updates, and transferring existing accounts/characters.

Install/start **OrbStack on macOS**, **Docker Desktop with Linux containers**, or **Docker Engine with Compose on Linux**, then run from this repository:

```sh
docker compose up --build -d
```

Open **http://localhost:3001** on the Docker host. On another computer, phone, or tablet on the same network, open **http://YOUR-HOST-LAN-IP:3001**. Use the host computer’s LAN address, not `localhost` or a container IP. On Windows, run `ipconfig` and look for your active Ethernet/Wi-Fi IPv4 address. A DHCP reservation keeps that address stable.

The container serves both the built React app and API on port 3001, listens on all host interfaces through the published port, runs as a non-root user, restarts automatically while Docker is running, and has a `/healthz` health check. No Node/npm installation is needed on the host. Browser-generated IDs work over plain HTTP LAN addresses as well as HTTPS/localhost.

### Ports and local HTTP

Compose defaults to `APP_BIND_ADDRESS=0.0.0.0`, `APP_PORT=3001`, and `SECURE_COOKIES=false` so sign-in works over local-network HTTP even though the container runs in production mode. HttpOnly and SameSite cookies and same-origin mutation protection remain enabled. Outside Compose, production cookies remain Secure by default. Use this HTTP setup on a trusted local network; an Internet/HTTPS deployment needs its own TLS/proxy configuration and Secure cookies.

To change the published port, create a `.env` file beside `compose.yaml`:

```dotenv
APP_PORT=8080
```

Then run `docker compose up -d` and visit port 8080 instead. To restrict access to the host only, set `APP_BIND_ADDRESS=127.0.0.1`. Leave it at `0.0.0.0` for other devices.

If the host opens the app but other devices cannot, confirm they are on the same network and allow inbound TCP traffic on the chosen port in the host firewall. On Windows **Private** networks, the following command in an administrator PowerShell allows only local-subnet clients:

```powershell
New-NetFirewallRule -DisplayName "Character Keeper LAN" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3001 -RemoteAddress LocalSubnet -Profile Private
```

Use your configured port if different. Guest Wi-Fi/client isolation can prevent device-to-device access. Docker Desktop must remain running for the app to be available.

### Public origin for HTTPS deployments

The production deployment at `https://dnd.everetttang.com` needs `PUBLIC_ORIGIN=https://dnd.everetttang.com` and `SECURE_COOKIES=true` in its `.env` or Dockge environment editor. Keep existing port settings. Compose forwards the public origin into the container so requests from the HTTPS site are accepted even when the tunnel connects internally over HTTP. Use the exact origin with no trailing slash or path.

For the separate local HTTP development deployment, leave `PUBLIC_ORIGIN` blank and keep `SECURE_COOKIES=false`. An origin configured for the production domain will reject mutations from a different development address.

After changing the configuration, redeploy in Dockge or run `docker compose up -d --build --force-recreate app`. A restart alone does not apply environment changes. To check the running values without dumping other environment settings:

```sh
docker compose exec app node -e 'console.log({PUBLIC_ORIGIN:process.env.PUBLIC_ORIGIN,SECURE_COOKIES:process.env.SECURE_COOKIES})'
```

On an older Compose file, add `PUBLIC_ORIGIN: "https://dnd.everetttang.com"` directly under `services.app.environment` for production and redeploy. This setting applies to registration, saving, archiving, restoring, and other mutations. Unrelated origins remain rejected.

### Persistent accounts and characters

Docker stores SQLite files in the named `keeper-data` volume mounted at `/app/data`. Accounts, sessions, and characters survive container restarts, rebuilds, and `docker compose down`. The volume starts with a new database; your existing host `data/` folder is not automatically imported. Avoid `docker compose down --volumes` unless you intend to delete Docker’s stored data.

To import existing local accounts **before using a fresh Docker database**, stop the local Node server so SQLite and its WAL files are consistent. Keep a backup of your host `data/` directory. Build/create the container without starting it, copy the entire directory, and fix ownership:

```sh
docker compose build
docker compose create
docker compose cp ./data/. app:/app/data/
docker compose run --rm --no-deps --user root app chown -R node:node /app/data
docker compose up -d
```

These import commands replace files in the Docker database directory; do not run them over a Docker database containing accounts/characters you need to retain. If a container is already running, stop it first with `docker compose stop`.

To back up Docker data while the app is stopped:

```sh
docker compose stop
docker compose cp app:/app/data ./backups
docker compose start
```

The host `data/`, `backups/`, `.env`, generated artifacts, and Git metadata are excluded from the image build context. The bundled source spell catalog is included.

### Manage the container

```sh
docker compose ps                  # status and health
docker compose logs -f app         # server logs
docker compose up --build -d       # rebuild after source changes
docker compose stop               # stop, keep container/data
docker compose start              # start again
docker compose down               # remove container/network, keep data volume
```

## Administrator access and application logs

Register your own account normally, then grant it admin access from the app directory on the Docker host:

```sh
docker compose exec app node server/admin.mjs grant YOUR_ACCOUNT_EMAIL
```

For the Mac mini deployment, first run `cd ~/Homelab/compose/d-d-character-tracker` in Mac Terminal. After granting access, refresh the app and select **Admin logs** in the sidebar (or the **Navigate** dropdown on mobile). No default admin password is included, and public registration cannot grant admin privileges. Admins use their normal account credentials; their character vault remains private to that account.

The viewer shows application activity, timestamps, severity, account IDs, request route templates, HTTP statuses, and durations. Filter by severity, refresh the latest results, or page through older entries. Logs cover sign-in/registration attempts, character operations, rejected requests, admin grants/revocations, and normal server starts/stops. Request failures appear as warnings or errors according to HTTP status. Logs omit passwords, cookies, request bodies, query strings, character names/content, and raw exception messages. Account IDs identify the account involved without exposing email addresses. Successful log-view requests are excluded to avoid filling the log with its own reads.

Logs and admin assignments persist in the existing SQLite volume. Entries expire as new events are written, with a maximum of 30 days or 10,000 entries. Database migrations happen automatically on startup for existing installations. The viewer displays application events recorded after this upgrade; Docker build output, deployment updater output, and historical container console logs remain in Dockge.

To revoke access immediately, including for existing sessions:

```sh
docker compose exec app node server/admin.mjs revoke YOUR_ACCOUNT_EMAIL
```

For a local Node deployment, use `node server/admin.mjs grant YOUR_ACCOUNT_EMAIL` (or `revoke`) from the repository root. These commands require access to the server/database; there is no public admin-promotion endpoint.

## Included

### Character archive

Open a character and choose **Archive character** at the bottom of the sheet. Confirmation saves the current edits and moves the complete sheet into **Character archive**, separate from the active vault. If saving fails, the character stays active. Open the archive using **Character archive** beside **Create character** on the **My characters** page (desktop and mobile); search by name, class, or campaign and choose **Restore character** to return it to **My characters**. Restore a character before editing, exporting, or permanently deleting it in the sheet.

The archive retains character IDs, stats, spells, weapons, inventory, and journal, and persists in the existing SQLite volume. Archive status is separate from the sheet data, and its table is created automatically on upgrade. Accounts can archive, list, and restore only their own characters. Archiving is not permanent deletion.

### In-app guide

Open **How to use** in the sidebar or the mobile **Navigate** dropdown for step-by-step guidance on creating characters, saving edits, preparing and casting spells, equipping weapons, leveling up, exporting PDFs, changing passwords, and reporting bugs. The guide has topic links and an administrator section visible to admins.

### Change your password

Open **Account settings** in the sidebar, or select it from **Navigate** on mobile. Enter your current password, a different new password of 10–128 characters, and the matching confirmation. After a successful change, your current browser stays signed in with a renewed session; all previous sessions are invalidated. Your characters, account details, and admin permissions are preserved.

The change requires an authenticated session and the current password. Passwords are hashed with a fresh salt, and change attempts are limited to 10 per account per 15 minutes. Application logs record the outcome without passwords or tokens. Forgotten-password recovery is available from the sign-in page when Resend is configured.

### Bug reporting

Signed-in players can choose **Report a bug** to submit a title, description, and optional reproduction steps. Their **My reports** list shows only their own reports and their current status. Administrators can open **Admin bugs** to see all player reports, filter by status, and mark them Open, In progress, or Resolved. On mobile, use the **Navigate** dropdown for characters, reports, and admin pages (including Admin logs).

Reports persist in SQLite alongside accounts and characters; the database table is created automatically on upgrade. Each account can submit up to 10 reports per hour. Report text is displayed as plain text and is excluded from application audit logs. Production and development deployments keep reports in their own databases. Reports are stored within the app; they are not sent to GitHub or email.

### Character features

- Email/password registration and sign-in, scrypt password hashes, expiring HTTP-only sessions, sign-out, login rate limiting, and same-origin mutation checks.
- Server-side ownership enforcement: each account sees and changes only its own characters.
- Character creation, class/species/background details, levels, campaigns, search and class filters.
- Ability modifiers, proficiency bonus, skill proficiency/expertise, saving throw proficiency, passive Perception, and d20 rolls.
- HP, temporary HP absorption, damage/healing, AC, speed, conditions, Heroic Inspiration, and death save trackers.
- Attacks, limited-use resources, a class/level-filtered Wikidot spell picker with automatic descriptions, spell preparation, automatic spell slots with a manual override, inventory/equipped items, quantities, gold, features, and a journal.
- A Wikidot weapon catalog, custom weapons, class-based proficiency, mastery allowances, equipment/hand counters, per-weapon overrides, and Overview attack controls with ammunition/thrown-stock/limited-use tracking.
- Explicit saves, unsaved-change prompts, visual PDF/print export, and character deletion.
- Responsive desktop and mobile layouts.
- Light/dark themes with a persistent browser preference and system-theme default. PDF exports remain light and printer-friendly.

Character records live in `data/keeper.sqlite` (created automatically, excluded from Git). Back up this directory with the server stopped. Character edits save automatically about one second after the last change. Wait for **All changes saved** before leaving, refreshing, or signing out; **Save character** saves immediately or retries a failed save. Failed saves keep edits on the open sheet and show an error. Requests run one at a time, including when you edit during a save; the latest changes are saved next. Export includes the current unsaved values.

Use the **Dark theme / Light theme** button on the sign-in screen or near the bottom of the sidebar to switch appearance. On mobile it is a sun/moon icon in the top bar. The preference is stored in this browser, independently of the player account. Until a theme is selected, the app follows system appearance; it also responds to system changes and synchronizes explicit selections across tabs. If browser storage is unavailable, switching still works for the current page.

### Export a player sheet

Open a character and choose **Export → PDF**, then select **Save as PDF** in your browser’s print dialog (or choose a printer for a paper copy). The export includes every sheet section, regardless of the current tab: combat stats, abilities, skills, saves, attacks, resources, spell slots, spells, equipment, features, and journal. It uses a dedicated, ink-friendly layout with selectable text and page breaks for long content. The browser controls paper size and margins; both Letter and A4 work. Turn off browser headers/footers for a clean sheet. Export uses your current edits without saving or changing the character in the database.

### Choose spells

The Spells tab uses the catalog imported from **D&D 2024 Wikidot**. The dropdown defaults to your character’s class and level. Search by name or filter by spell level, then choose a spell to load its full wiki description. Click **Add spell**, then **Save character**. Descriptions can be edited before adding; duplicate names are blocked. Existing spells remain intact. See the wiki synchronization section below for refresh and offline behavior.

Full casters, Paladin/Ranger progression starting at level 1, Warlock Mystic Arcanum, Bard Magical Secrets from level 10, and Fighter/Rogue characters whose subclass is entered as **Eldritch Knight** or **Arcane Trickster** have default filters. Warlock level 6–9 spells use Mystic Arcanum rather than Pact Magic slots. Bard Magical Secrets broadens level 1+ choices, not cantrips. Choose **All spells (special access)** for spells granted by a feat, species, subclass, or other exception; this bypasses class/level filters, but does not exempt a spell from preparation or cantrip limits. Use **Custom spell** for homebrew or content outside the SRD. Spell slots are tracked separately and do not unlock spells in the default picker.

The server caches the wiki catalog and fetched descriptions. Uncached descriptions require internet access; saved spells remain usable offline. Catalog updates run daily or through `npm run update:wiki`. Source links appear with imported entries, and legacy SRD attribution remains in the app and PDF exports; [SPELL_DATA_LICENSE.md](SPELL_DATA_LICENSE.md) covers the earlier bundled snapshot.

### Automatic spell slots and overrides

New characters use **automatic slots**. In **Features**, changing class, subclass, or level immediately updates slot maximums in **Spells**. Full casters, Paladins/Rangers (including level 1), Warlock Pact Magic, Eldritch Knights, and Arcane Tricksters are supported. Noncasting classes/subclasses receive zero slots. Cantrips do not consume slots. Automatic maximums are also enforced by the API when saving.

Under **Spells → Spell slots**, check **Manual override** to edit each level’s maximum (0–20). Overrides stay fixed through class/level changes and persist when saving/reopening. Uncheck it to restore current class defaults. Expended counts are preserved up to the new maximum; lowering a maximum clamps excess usage. Warlock expended counts move with the Pact Magic pool when its slot level increases. Slots do not automatically recover when leveling; use the circles to restore them after the appropriate rest.

Warlocks have only Pact Magic slots through spell level 5. Their level 6–9 Mystic Arcanum choices are separate once-per-Long-Rest uses, tracked by each spell’s Cast button on Overview. Automatic calculations assume a single class; use manual override for multiclassing, special grants, or house rules. The PDF shows the current slot counts and mode.

### Cast from Overview

Below Skills & saving throws, each ready spell appears **once under its base level**. Each level 1+ spell has a separate **Cast Lv 1**, **Cast Lv 2**, etc. button for each configured slot level at or above its base level. For example, a level 1 spell on a level 5 Wizard has buttons for casting at levels 1, 2, and 3. Clicking **Cast Lv 3** spends exactly one level 3 slot. Cantrips have one slot-free Cast button, and Mystic Arcanum has one button for its independent use.

Overview and Spells update together immediately. Buttons for depleted slot levels remain visible but disabled; casting never falls back to another level. Ready spells without a matching slot pool remain listed under their base level with casting disabled. Always-prepared feature spells use slots normally; feature-specific free casts, ritual casting, and other exceptional casting methods remain manual.

Warlocks use their Pact Magic pool for ordinary spells. An unlocked Mystic Arcanum spell instead expends its independent once-per-Long-Rest use without changing slots. **Restore after Long Rest** resets that spell’s use after the player has taken the rest. Spell descriptions and PDF status reflect the same character data; casting does not roll attacks/damage or automatically apply effects. Slot expenditure and Arcanum usage autosave, like other sheet edits. Use **Save character** to save immediately.

### Weapons, mastery, and attacks

Open **Weapons** to search the **D&D 2024 Wikidot weapon catalog**, grouped into Simple/Martial and Melee/Ranged categories. The picker defaults to base-class proficient weapons; uncheck the proficiency filter to see every weapon. Selection fills in damage, properties, range, weight, cost, and mastery information. Add the quantity and starting ammunition, optionally equip the weapon, then **Save character**. Owning multiple copies is supported. Use **Custom weapon** for homebrew or magic weapons, or edit an existing weapon’s name, dice, properties, ability, proficiency, magic bonus, and other attack/damage adjustments.

The armory shows weapons owned, equipped entries, hands occupied, and mastered weapon kinds against their limits. Full-class proficiency, Rogue Finesse/Light and Monk Light weapon training are supported. Base mastery limits follow Barbarian, Fighter, Paladin, Ranger, and Rogue class/level progression; mastery counts distinct weapon kinds rather than duplicate copies. Barbarian mastery choices require melee weapons, and standard mastery choices require proficiency. Enable **Manual weapon limits** for grants or house rules, and use per-weapon proficiency/ability overrides for subclass or other features. Mastery details are reminders; their effects are resolved by the player.

Each equipped entry represents one held copy even when its quantity includes spares. A normal weapon uses one hand, a Two-Handed weapon uses two, and a Versatile weapon’s equipped grip can be set in its editor. A Lance can use a one-handed grip when mounted; the app does not track whether the character is mounted. Use the shield checkbox to reserve a hand (armor class is edited separately). Equipping or adding a weapon that exceeds the current hand limit is blocked. Existing over-limit selections are retained with a warning after a class/limit change. One-handed Ammunition weapons require an additional free loading hand when attacking. There is no class-based cap on how many weapons can be owned.

**Overview → Equipped weapons** lists each equipped weapon once, with its available melee, one-/two-handed, thrown, or ranged attack buttons. Attack bonuses use the appropriate STR/DEX modifier (the better one for Finesse), proficiency where trained, and configured bonuses. Two-handed Versatile attacks use the larger damage die and need enough free hands. Choose normal, Advantage, or Disadvantage; the Heavy weapon ability requirement is applied automatically, including cancelling Advantage where applicable. An attack rolls the d20 and damage **if it hits**; natural 1 misses, and natural 20 doubles damage dice before adding modifiers once. It does not determine ordinary hits against a target AC or apply damage/effects to another character.

Ranged Ammunition attacks expend one tracked ammunition unit; throwing expends one owned copy. These resources are spent even on a miss. Optional limited weapon uses expend one use per attack. Buttons disable when stock, ammunition, uses, or hands are unavailable. Restock/recover ammunition and thrown weapons, or restore limited uses, in the weapon editor. **Save character** persists all changes, and PDF exports include weapon stats, equipment/mastery status, ammunition, and uses. General Inventory remains separate: existing manually entered weapons and attacks are preserved without automatic conversion or duplication.

The app does not automate attack/action counts, range/target conditions, off-hand extra-attack damage, armor eligibility penalties, Monk Martial Arts, Rage, fighting styles other than Defense, mastery effects, or every feat/subclass exception. Set the appropriate ability/damage/proficiency/hand overrides and resolve these rules at the table. Property descriptions and weapon notes remain editable. Source links appear in the app/PDF; [WEAPON_DATA_LICENSE.md](WEAPON_DATA_LICENSE.md) covers the legacy SRD snapshot. Attacks use saved weapon data; background catalog updates contact Wikidot.

For sheets saved before automatic slots existed, empty or already-standard maximums adopt automatic mode. Existing custom maximums are preserved in manual mode; turn off **Manual override** to adopt class defaults. No stored custom values are overwritten by merely opening a sheet.

### Prepared spells and known cantrips

**Spell preparation** shows class cantrips known and level 1+ spells prepared against the 2024 class-table allowances. The prepared allowance is shared across all spell levels and is independent of spell slots and ability scores. Cantrips in the list count as known and are always available; remove one before adding a replacement if the allowance is full. Level 1+ library entries do not count until prepared, so Wizard spellbooks and saved references can contain more spells than the prepared limit. Choose **Prepare when added**, or check an existing class spell to prepare it. Unchecking always frees a prepared choice. The app blocks additions of excess class cantrips and preparation of excess class spells in both the browser and API.

Standard limits cover the eight spellcasting classes plus Eldritch Knight and Arcane Trickster. Full caster class tables differ (including Sorcerer’s starting allowance and Wizard’s higher-level progression). Paladins and Rangers have no base-class cantrips. Select **Feature grant (extra allowance)** while adding, or use a spell’s source selector, for a legitimate extra cantrip or always-prepared spell granted by a species, feat, subclass, Divine/Primal Order, invocation, or another feature. These are excluded from base counts and always available; record the granting feature in the description. Grants and their eligibility are declared by the player, not automatically assigned. Warlock level 6–9 choices are Mystic Arcanum selections, separately limited to one per unlocked spell level (at Warlock levels 11, 13, 15, and 17).

Enable **Manual preparation limits** to set custom cantrip and prepared-spell totals (0–200), for multiclassing or house rules. These totals persist and are independent of manual slot overrides. Disabling the override restores class-table limits. The app does not manage rest/level-up replacement timing or every feature’s eligibility restrictions. Existing sheets that exceed a newly lowered limit keep their spells and show a warning; counts already over their limit cannot increase further, but can be reduced and saved. No spells are silently deleted or unprepared. PDF exports include counts, overrides, warnings, and each spell’s known/prepared/granted/Arcanum status.

### JSON character backups

Choose **Export → JSON** on a character sheet to download its full current data, including unsaved edits, weapons, spells, inventory, and journal. In **My characters**, choose **Import JSON** and select a Character Keeper export (version 1, up to 5 MB). The imported sheet is saved as a new character in your account and opens immediately; existing characters are never replaced. Account details, character IDs, and archive status are excluded. Import uses the same field validation and preparation/equipment limits as creating a character; rejected files show an error without creating a sheet.

### Official subclasses

The character creator and **Features → Subclass** offer all 48 subclass names from the **2024 Player’s Handbook**, filtered to the selected class. Official choices unlock at level 3. The picker shows reached subclass feature levels and the next milestone, based on the class’s progression. Names were checked against [Wizards’ 2024 overview](https://www.dndbeyond.com/posts/1810-updates-in-the-players-handbook-2024); progression follows the [2024 class tables](https://www.dndbeyond.com/sources/dnd/br-2024/character-classes).

Use **Custom / other source** for homebrew, older books, or other supplements. Existing names are preserved, including after changing class or lowering level; warnings flag incompatible official names or selections below level 3. Selection persists through saving, archive/restore, JSON, and PDF. Eldritch Knight and Arcane Trickster drive the existing automatic spell slots, preparation limits, and Wizard spell access. Other subclass abilities, resources, bonus spells, and combat effects are entered and resolved manually; selecting a subclass does not grant feature text or change stats automatically.

## Rules scope

This is a **manual character builder and play tracker with a Wikidot catalog and automatic spell slots**. Use the [D&D 2024 wiki](https://dnd2024.wikidot.com/) to choose options. Enter final ability scores including background bonuses, HP, class features, and equipment yourself. New characters calculate AC automatically; existing characters keep their manual AC until you select automatic mode under Inventory. Changing class or level updates proficiency, the spell picker, and automatic slot maximums, but does not automatically grant features, change HP, or remove previously added spells. Apply condition effects, exhaustion, multiclass rules, spellcasting modifiers, rest recovery, and situational bonuses manually. Resources and spell slots can be restored individually. New wiki classes and subclasses can be selected and their descriptions imported; classes outside the existing automated tables (including 2024 Artificer) require manual slot, preparation, and proficiency overrides. Importing a description does not execute or automatically implement its rules.

### Wiki synchronization

The server imports spell and weapon tables plus class, subclass, species (race), background, feat, mundane equipment, magic item, and miscellaneous rule references from **https://dnd2024.wikidot.com/** for 2024 characters and **https://dnd5e.wikidot.com/** for 2014 characters. Species/background/subclass fields suggest imported choices. In **Features**, browse wiki entries and add selected text to your features. In **Inventory**, browse equipment and magic items and add them to your equipment list. Full descriptions load from the server when selected; mundane equipment with no separate page uses its table row. Each entry includes a source link. Long reference pages can be edited down before adding them to a character.

On first startup the server imports indexes in the background. Choices appear once that import succeeds; an open browser checks the catalog every minute. The server checks for additions and changes every **24 hours**, and refreshes an overdue catalog on restart. Description pages are cached for 24 hours and refreshed when next opened. Requests are serialized and spaced out to avoid hammering the wiki. Only links on the configured wiki are fetched; HTML is converted to plain text.

The last successful catalog and fetched descriptions persist under `data/wiki/` (inside Docker’s existing `keeper-data` volume). Failed or incomplete imports keep the previous catalog. Previously fetched descriptions remain available during wiki outages; descriptions never fetched need a working connection. Existing saved character entries keep their text and choices when the catalog updates. Wiki updates can include unofficial material; the app preserves source names and links for table review.

To import immediately without waiting for the next scheduled refresh:

```sh
npm run update:wiki
```

Run this with the server stopped, then start it so it loads the refreshed file. In Docker, the running server handles updates automatically. Set `WIKI_AUTO_UPDATE=false` to use only the saved catalog and disable automatic index refreshes. The wiki must be reachable for the first import and for uncached descriptions. A wiki layout change may require parser maintenance; update errors appear with the catalog attribution. Legacy SRD snapshots and license files remain for earlier saved content and deterministic tests; live pickers use Wikidot.

There is no campaign sharing, DM dashboard, email verification, password recovery, yet. Accounts are separate players, not a shared party. The app uses Google Fonts with local system-font fallbacks.

## Build and verify

```sh
npm test
npm run build
npm start
```

Run `npm run test:autosave-browser` for focused autosave checks, including edits during a slow save and recovery from a failed request. Both browser checks use installed Google Chrome by default; set `PLAYWRIGHT_BROWSER_CHANNEL=chromium` to use a Playwright-installed Chromium instead.

Run `npm run test:browser` to test the full player flow in an installed Google Chrome. It uses an isolated in-memory database and writes desktop/mobile screenshots to the ignored `artifacts/` directory.

The production server serves the built app and API together at **http://127.0.0.1:3001**. `PORT` and `HOST` configure the listener. Outside Docker, the default listener is local to this computer. `NODE_ENV=production` defaults to Secure session cookies; `SECURE_COOKIES=true` or `false` explicitly sets that flag. Compose provides the LAN HTTP configuration described above. Keep the service same-origin; Internet deployments require HTTPS and appropriate trusted reverse-proxy/rate-limiting configuration. Running multiple server instances requires shared session/data storage and a shared rate limiter.

The integration tests cover registration, login, sessions/logout, character CRUD, validation, cross-account isolation, mutation protection, cookie configuration, health checks, and LAN-compatible IDs. The browser checks run through a mapped non-localhost HTTP hostname, verifying the full player flow when `crypto.randomUUID()` is unavailable. The SQLite API in Node.js 24 may emit an experimental-feature warning.

### Automatic stats and armor

Under **Inventory → Automatic stats & armor**, choose automatic or manual AC. Equip standard armor by name in Equipment (for example `Leather`, `Half Plate +1`, or `Plate Armor`). Light armor adds Dexterity, medium armor caps its Dexterity contribution at +2, and heavy armor ignores Dexterity. Equipped armor and shields must have positive quantity. Magic armor/shield names support +1 through +3. Multiple armor items trigger a warning and use only the highest single armor AC; shields never stack. The Weapons shield toggle and equipped inventory shields count as one shield for AC and hand usage.

Shield training follows your base class, with an override for feature grants. Unarmored Barbarians use Dexterity + Constitution; unarmored Monks use Dexterity + Wisdom when no shield is equipped. Select Defense, Jack of All Trades, and 2024 Alert when your character has those features. An AC adjustment supports other magic items, temporary effects, and custom traits. Feature notes and arbitrary equipment descriptions are not parsed. Skill proficiency, expertise, saving throws, initiative, passive Perception, character cards, and printed sheets use the current calculated values. Rules references: [equipment](https://www.dndbeyond.com/sources/dnd/br-2024/equipment) and [class features](https://www.dndbeyond.com/sources/dnd/br-2024/character-classes).

### 2024 backgrounds

The character builder and **Features** tab offer all 16 backgrounds from the 2024 Player’s Handbook, with ability score options, origin feat, skill proficiencies, tool proficiency, and a link to the equipment/rules reference. **Custom / other source** preserves homebrew and older backgrounds. Selection records the background name; apply the listed ability increases, proficiencies, feat effects, and starting equipment/gold using the sheet’s existing controls. Changing backgrounds does not add or remove those benefits automatically.

Background names and mechanical metadata were checked against [Wizards’ background overview](https://www.dndbeyond.com/posts/1785-the-backgrounds-and-origin-feats-in-the-2024), the [2024 free rules](https://www.dndbeyond.com/sources/dnd/br-2024/character-origins), and the [licensed Player’s Handbook compendium](https://roll20.net/compendium/dnd5e/Rules:Background%20Descriptions?expansion=32231). Narrative descriptions and feat rules text are not bundled.

### 2024 equipment catalog

**Inventory → Equipment → 2024 equipment catalog** includes 229 choices: all 38 standard weapons, 13 armor/shield entries, tools and their instrument/gaming-set variants, adventuring gear, seven equipment packs, ammunition bundles, spellcasting focuses, mounts and animals, tack, land/air/water vehicles, barding, and food/drink. Search or filter by category, choose a quantity, and optionally equip the item. Weight, price, and rules details are copied onto the owned entry. **Custom item** supports homebrew gear.

Weapons added here go to **Weapons** with full attack statistics and resource controls. Equipped armor and shields affect automatic AC; shields also occupy a weapon hand. Barding belongs to the mount and does not affect rider AC. Ammunition is sold by the bundle shown in its name; update the weapon’s ammunition count separately when loading it. Equipment packs stay as one entry with their contents listed in the description.

Adding gear does not spend gold. Item actions, consumption, tool checks, mount/vehicle statistics, carrying weight, and temporary effects are resolved manually. Service prices are available as a reference below the picker. This covers the standard [2024 equipment chapter](https://www.dndbeyond.com/sources/dnd/br-2024/equipment), including its Potion of Healing and cantrip/level-1 Spell Scroll entries; the separate DMG magic-item collection and setting-specific gear are not bundled. Data source, license, changes, and refresh instructions are in [EQUIPMENT_DATA_LICENSE.md](EQUIPMENT_DATA_LICENSE.md).

### Optional starting kits

In **Create character**, choose **New character** to default **Include starting equipment and gold** on (you can uncheck it), or choose **Existing character** to default it off. Enable the equipment option to choose the published 2024 class and background packages or their gold alternatives. All 12 classes and 16 backgrounds are supported, including Fighter’s two equipment packages. Select any required instrument, artisan’s tools, gaming set, or holy-symbol form before creating the character. The preview follows the current class and background; changing either replaces that part of the selection, and nothing is added until creation. Custom/older backgrounds have no preset package and can be equipped manually.

Class and background gold are added together. Weapons go into the armory, with bow/crossbow ammunition in their counters; ammunition is not duplicated as inventory bundles. Packs remain bundled. Duplicate matching grants combine quantities, while books with different subjects and spellcasting-focus staves remain distinct. Included armor and shields may start equipped; weapons start stored. Wizard equipment packages include a class spellbook, and focus Quarterstaffs are added as weapons with a focus note. Turning the option off retains the manual, empty-equipment start.

Under the [2024 creation rules](https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character), class and background provide equipment; core species/races provide traits rather than separate kits. Species-specific homebrew gear can be added manually. These are the normal level 1 kits; additional higher-level starting wealth and magic items are determined with the DM. Kits add gear and gold only; abilities, proficiencies, feats, HP, and spells still use the sheet’s existing controls.

### New characters, existing characters, and point buy

The builder first asks whether this is a **New character** or an **Existing character**. New characters default to point buy and starting equipment on; existing characters default to manual final scores and starting equipment off. Both defaults can be changed before creation.

After class, species, and background are selected, **Point buy** provides the 2024 27-point budget with base scores from 1 through 15 (starting at 8), nonlinear costs for 14 and 15, remaining points, background increases, final scores, and modifiers. Overspending and duplicate/ineligible background increases are prevented. You may leave points unspent. **Reset to 8** clears purchases; **Use standard array** assigns a valid 27-point distribution. Choose +2/+1 or three +1 background increases. Changing backgrounds recalculates increases from the same base scores; bonuses never accumulate. Custom or older backgrounds can select any abilities with DM guidance.

Open **Point-buy help** for the cost table and rules explanation. In the 2024 rules, ability increases come from backgrounds rather than species/race. **Manual final scores** supports existing, rolled, or house-rule characters and does not add background bonuses. Only final scores are saved; creation choices do not modify existing sheets.

The character builder uses three pages: **1. Character details** (new/existing, name, class, species, background, subclass, level, campaign), **2. Starting equipment**, and **3. Point buy & ability scores**. Back and Next preserve draft choices. Only page 3 creates the character; existing characters can enter manual final scores there.

Point buy includes a house-rule extension: each base-score step below 8 refunds one point, down to a minimum score of 1. For example, a score of 6 adds 2 points to the normal 27-point allowance. The budget display separates refunds from purchase spending; raising reduced scores spends their refunds back. Base scores still cap at 15. Standard 2024 point buy itself has a minimum of 8; the help panel identifies this extension.

### Password recovery email

Set `RESEND_API_KEY` and `EMAIL_FROM="Character Keeper <info@everetttang.com>"` in the production Dockge `.env` editor. Keep `PUBLIC_ORIGIN=https://dnd.everetttang.com` and `SECURE_COOKIES=true`. Use the updated Compose file, which forwards the email settings into the server, then rebuild/redeploy the app. Never commit the API key or put it in a `VITE_` variable.

Choose **Forgot password?** on the sign-in screen. Reset links expire after 30 minutes, work once, and invalidate all sessions and outstanding links on success. Changing a password while signed in also invalidates outstanding links. Requests return the same message for existing and unknown accounts, with a maximum of three emails per address per hour and the existing shared IP request limit. Reset tokens are stored only as hashes and placed in URL fragments to keep them out of HTTP access logs. Disable Resend click/open tracking for these emails. Email delivery failures create a generic audit event without email addresses or tokens.

After deployment, request a reset for your own account, check the sender and link origin, complete the reset, and confirm the old password and used link fail. Production email delivery needs this live check; automated tests use a simulated email sender.

For local HTTP recovery testing, set `PUBLIC_ORIGIN` to the exact browser origin (for example `http://10.68.68.230:3010`) and `SECURE_COOKIES=false`. Recreate the container after changing these settings. HTTP recovery is disabled when Secure cookies are enabled. The reset email points to the configured origin; open it on a device that can reach the local network. Use an account registered in the development database.

When Resend is configured, new bug reports are also emailed separately to every account currently granted admin access, using each admin's registered email address. Notifications include the report ID, reporter name/email, submission time, title, description, and steps. They use the existing `RESEND_API_KEY` and `EMAIL_FROM` settings. Reports remain saved if email delivery fails; a generic failure is recorded in Admin logs. Notifications are best effort with no automatic retry, and are not sent for status updates or historical reports.

### Character photos

Open a character and choose **Upload photo** beside **Appearance & personality** in the **Features** tab. JPG, PNG, and WebP files up to 10 MB are accepted and resized to a maximum of 768 pixels on the longest side, then saved as JPEG with the character through autosave. The photo appears on the sheet and vault card. **Replace photo** changes it; **Remove photo** restores the class artwork. Photos are stored in the character's SQLite data and included in JSON exports/imports, so existing database backups include them. Transparent areas are flattened onto white. Existing characters work without a photo.

### Character editions

The character creator supports **D&D 5e (2024)** and **D&D 5e (2014)**. The edition is saved with the character, appears on the sheet/vault/PDF, and travels with JSON exports/imports. Existing characters and old exports without an edition retain 2024. An existing character's edition cannot be changed through the API; create a new character to use another ruleset.

2014 characters use **https://dnd5e.wikidot.com/** for spells, weapons, classes, subclasses, races/lineages, backgrounds, feats, equipment, magic items, and references. They have separate server catalog/description caches under `data/wiki-2014/`; 2024 keeps `data/wiki/`. Both update daily and preserve the last successful snapshot when a refresh fails. Same-origin Wikidot redirects are followed safely for moved lineage pages. The first import runs in the background and may take a minute; wait for it before applying a starting kit. Optional, setting-specific, UA, and homebrew content on the wiki still needs DM approval.

2014 automation includes class spell-slot tables (including Artificer and the two wizard-casting subclasses), spells-known limits, ability-based prepared limits, subclass starting levels, proficiency, no weapon mastery, Small/Tiny Heavy disadvantage, Alert's +5 initiative, and Jack of All Trades on initiative. 2014 point buy uses 8–15 and 27 points, with editable racial ability increases instead of background increases. Class starting-kit choices, named weapons/ammunition, focus/tool choices, and the 13 core backgrounds' equipment/gold use Wikidot metadata. Custom backgrounds and unusual conditional features remain manually managed, as with custom 2024 options. Armor/shields from starting kits are equipped; weapons are added unequipped.

As in 2024, reference text does not execute rules: HP, feature grants, situational effects, multiclassing, action counts, and spell/weapon exceptions are managed on the sheet. Full descriptions load on demand and include source links. Special weapons whose behavior cannot be represented by the numeric damage model remain available as source references/custom entries.

To manually refresh the 2014 catalog, run `npm run update:wiki -- 5e-2014` with the server stopped. To regenerate the bundled mechanical progression and core background metadata from Wikidot before rebuilding, run `node scripts/update-2014-data.mjs`. Browser coverage: `npm run build && node scripts/editions-browser-check.mjs`.

### Character creation dropdowns

Class, species (race/lineage in 2014), and background are selected from dropdowns using the character's edition catalog. Choose **Custom / homebrew** at the bottom to type another name. Custom classes are explicitly marked in character data and remain intact through saving and JSON export/import. Use manual slots/preparation/proficiency overrides for homebrew mechanics; automatic standard-class starting kits are disabled when creating a custom class. Add its equipment manually after creation.

The 2014 lineage selector imports all 83 entries currently linked in the Wikidot lineage table, including setting-specific lineages and distinct `(UA)` variants. Older incomplete cached lineage lists are repaired from the index at server startup without waiting for the daily refresh. Refresh the browser after updating/restarting the server.
