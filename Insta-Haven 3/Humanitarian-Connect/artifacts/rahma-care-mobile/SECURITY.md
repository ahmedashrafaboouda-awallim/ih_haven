# RahmaCare Mobile — Security Notes

RahmaCare serves vulnerable users in Gaza. Staff devices may be seized or operate
on hostile networks, so transport security and on-device data handling matter.

---

## 1. CSV export is shared as a file, not as text (R2-33)

The org admin screen (`app/orgs/[slug].tsx`) exports today's team/case CSV.

- **Web:** triggers a normal browser download (Blob → `<a download>`).
- **Native (iOS/Android):** the CSV is written to the app's **private cache
  directory** via `expo-file-system/legacy` (`FileSystem.cacheDirectory` +
  `writeAsStringAsync`; SDK 54 moved these to the legacy subpath) and handed to
  the OS share sheet as a **file** via
  `expo-sharing` (`Sharing.shareAsync(fileUri, { mimeType: 'text/csv', UTI:
  'public.comma-separated-values-text' })`).

Why: the previous implementation passed the full CSV body as `Share.share({
message })`. A text share also lands the entire export in the system clipboard
and in whatever app the user taps — leaking data far beyond the one intended
destination. A file share is a deliberate "save / send this file" action.

If no share target is available (`Sharing.isAvailableAsync() === false`, e.g.
some emulators / locked-down devices) the UI surfaces an honest error instead of
silently dropping the file.

> Native modules added: `expo-file-system`, `expo-sharing`. After pulling these,
> run `pnpm install` and produce a **new native build** (EAS / `expo prebuild`) —
> they ship native code and are **not** available via an OTA JS update.

---

## 2. TLS certificate / SPKI pinning (R2-34) — CONFIG + DOCS, PINS PENDING

> **Status: scaffold only.** The real SPKI pins and the native build are an ops
> task. `app.json` carries the *structure* with clearly-marked
> `<REPLACE_WITH_REAL_SPKI_PIN_*>` placeholders. **No live pins are committed.**
> Do not ship the placeholders.

Pinning binds the app to a known server public key (SPKI), so a network attacker
holding a fraudulent-but-"valid" CA-issued certificate (compromised/rogue CA,
state-level MITM, corporate TLS-intercepting proxy) still cannot read or alter
traffic. App Transport Security (iOS) and a plain HTTPS config only require a
*trusted* chain — they do **not** pin.

### Which host(s) to pin

Pin the **production API host** that backs `apiBase` in `lib/api.ts`
(`https://<EXPO_PUBLIC_DOMAIN>/api`). Replace `<REPLACE_WITH_PRODUCTION_API_HOST>`
with that hostname. Pin the API host and, if served separately, any host the app
loads sensitive data from. Do **not** pin Expo/Replit dev tunnels — pinning is
for standalone production builds only.

### How to compute the SPKI pin

Pin the **Subject Public Key Info (SPKI)** SHA-256 (base64), not the whole cert,
so the pin survives certificate renewal as long as the key (or its CA's key) is
reused.

From the live server:

```sh
openssl s_client -connect <host>:443 -servername <host> </dev/null 2>/dev/null \
  | openssl x509 -pubkey -noout \
  | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -binary \
  | openssl enc -base64
```

From a certificate file (`cert.pem`):

```sh
openssl x509 -in cert.pem -pubkey -noout \
  | openssl pkey -pubin -outform der \
  | openssl dgst -sha256 -binary \
  | openssl enc -base64
```

Prefix the result with `sha256/` (e.g. `sha256/AAAAAAAA...=`).

### Pin-rotation plan (primary + backup) — REQUIRED

Always ship **two** pins so certificate renewal never bricks the app:

1. **Primary pin** — the SPKI of the certificate currently in production.
2. **Backup pin** — the SPKI of either the next key (pre-generated and held
   offline) **or** the issuing CA's intermediate key. With a valid backup pin,
   the server can rotate to the new cert and existing installs keep validating.

Rotation procedure:

1. Generate the next leaf key/cert **before** the current cert expires.
2. Ship an app update whose pin-set contains `{ current, next }`.
3. Wait for that update to reach the fleet (allow margin past cert expiry).
4. Rotate the server certificate to `next`.
5. In a later app update, drop the retired pin and add a fresh backup.

Set a **renewal reminder well before cert expiry**; if every pinned key rotates
out before users update, the app loses connectivity. Keep the backup key offline.

### Where the pins go at build time

Pinning takes effect **only in a standalone / custom build** (EAS / dev-client) —
**never in Expo Go**.

**Android** — add `res/xml/network_security_config.xml` and reference it from the
`<application>` tag (`android:networkSecurityConfig="@xml/network_security_config"`):

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <!-- cleartextTrafficPermitted="false" => never fall back to plain HTTP -->
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="false"><REPLACE_WITH_PRODUCTION_API_HOST></domain>
    <pin-set expiration="2027-01-01">
      <pin digest="SHA-256"><REPLACE_WITH_REAL_SPKI_PIN_PRIMARY></pin>
      <pin digest="SHA-256"><REPLACE_WITH_REAL_SPKI_PIN_BACKUP></pin>
    </pin-set>
  </domain-config>
</network-security-config>
```

> `expiration` is a safety valve: after that date Android stops enforcing the
> pins (fails open) rather than locking users out — set it to your next planned
> rotation and refresh it on each update.

Wire the XML into the prebuild via an Expo config plugin (or a `withAndroidXml`
mod) so it survives `expo prebuild`. `expo-build-properties` keeps
`usesCleartextTraffic: false` but does **not** inject the `<pin-set>` itself.

**iOS** — ATS already forces TLS 1.2+ and forbids cleartext, but does not pin.
Implement SPKI pinning with a native pinning plugin / `URLSession`
server-trust-evaluation delegate added at build time, fed the same two pins.
Keep ATS exceptions out of `Info.plist`.

### Why no runtime pinning library is wired in yet

Adding a runtime pinning library now — with placeholder/empty pins — would make
**every** HTTPS request fail and break the JS bundle. The library/native config
must be enabled in the **same build** that carries real pins. Until then this is
config + documentation only.
