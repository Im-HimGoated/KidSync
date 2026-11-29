# KidsSync iPhone release

This is the release configuration for App Store Connect app **6838889267** and
iOS bundle identifier **com.kidssync.app**. Run commands from `mobile/`.

`eas.json` defines a signed device/store production build, remotely managed build
numbers and the exact submission target. It contains no private key, credential
path or Apple account login. It does not start builds, upload anything, submit an
App Review request or invite testers when changes are pushed to Git.

## Version 1.0 launch checklist

Apple rejected the US version 1.0 submission on November 29, 2026 and requested more information under Guideline 2.1. **Build 4 is still selected.** The version is configured for automatic release after approval. [App Review](https://appstoreconnect.apple.com/apps/6838889267/distribution/reviewsubmissions)

- [x] Upload build 4, record its encryption declaration, and enable internal
  TestFlight testing. The signed archive passed signature and provisioning checks.
- [x] Test build 4 on a physical iPhone. Andrew confirmed he tested it on his phone.
- [x] Set the US price to free and complete the listing text, category,
  copyright, content rights, age-rating answers, and support and privacy links.
- [x] Save the private App Review contact, instructions, and verified demo login.
- [x] Select build 4 for the public version draft.
- [x] Approve the eight English screenshots for build 4. The approved order and
  package verification are in [screenshot preparation](#app-store-screenshot-preparation-november-28-2026).
- [x] Upload all eight approved screenshots and verify their order in the English (US) iPhone listing.
- [x] Publish the App Privacy questionnaire. App Store Connect confirmed publication
  by Yu Sun on November 28, 2026. The label lists 12 data types linked to the user
  for app functionality and none used for tracking. [App Privacy](https://appstoreconnect.apple.com/apps/6838889267/distribution/privacy)
- [x] Check the live version 1.0 listing. Build 4 is valid and selected, all eight
  screenshots are complete and in order, and the US storefront price is free.
  The reviewer contact and demo sign-in fields are populated, both public support
  and privacy pages load, and App Store Connect has enabled **Add for Review**.
- [x] Add version 1.0 with build 4 to the App Review draft. App Store Connect
  returned **Ready for Review** for the version, draft item and submission,
  with an empty submission date. [App Review](https://appstoreconnect.apple.com/apps/6838889267/distribution/reviewsubmissions)
- [x] Submit version 1.0, build 4, for App Review. Apple recorded the submission
  on November 28, 2026 at 5:43 p.m. PST and confirmed **Waiting for Review**
  for both the submission and the app version.
- [ ] After Apple approves the submission, verify the public US App Store listing.

### November 29 review follow-up

Apple asked for a physical-device video, the app’s purpose and audience, reviewer setup instructions, third-party services, regional differences, and relevant content rights documentation. Apple did not cite a separate technical defect in its message.

- [x] Verify that Apple’s saved fictional reviewer login opens the **Review Family** calendar. **Library story time** repeats Mondays and **Family picnic** repeats Saturdays.
- [x] Identify all four photographs bundled in build 4. Each file matched the credited Pexels source. The artwork document includes photographer credits, source links and the applicable licenses. [Artwork sources and licenses](../assets/kidssync-build-4-artwork-credits.pdf)
- [x] Deploy the reporting links in website Help, beside shared comments, and on the privacy page. Check production reporting links and the exact artwork PDF. Verify the existing owner ban against a local database fixture.
- [x] Save and read back Apple’s expanded private reviewer Notes, including the known sharing limitation, services, walkthrough and artwork link. App Store Connect confirmed build 4 remained selected and the submission remained unresolved.
- [x] Change the website’s shared-calendar view to request only the selected calendar. Revocation clears the open view on refresh. Delayed responses cannot overwrite another calendar’s draft. The tested website uses the same checked function whose definition was verified in production.
- [x] Prepare the fix for a separate calendar privacy issue found during our review. On November 29 the production policy allowed an active member to read the owner’s combined schedule. The corrected iPhone client requests one authorized calendar at a time. The database migration restricts raw schedule reads to the owner and keeps a limited invitation preview. The integrated suite passed 1,003 tests. Separate database checks covered two calendars under the same owner, revocation, owner sync, and upgrade from build 4’s schema.
- [x] Activate the reviewed calendar privacy migration in KidsSync production on November 29 with publisher approval. All ten database configuration checks passed. With three fictional identities and two calendars belonging to one owner, the production database returned only the explicitly shared calendar to the caregiver and denied an unrelated account access to both. After the owner shared both calendars and revoked one membership, the caregiver retained only the other calendar. The owner could still read the full schedule. All six behavioral checks passed under the normal authenticated database role, and the test transaction rolled back. The reviewer also signed in through the normal authentication service and opened the two weekly events in **Review Family**. Physical build 5 testing is pending. For shared views on older iPhone builds, use the web calendar if needed.
- [x] Verify the signed replacement archive for iPhone **1.0.0 (5)**, built from `b694b3a2417dc48b755295f70020438aaebf8d7c`. Expo finished at 10:43 a.m. Pacific on November 29. The original IPA passed macOS deep/strict signature verification, App Store provisioning, iPhone device-family, team, bundle ID and version checks. Its SHA-256 is `e505a7e6e08c09be7aa97f5be228e5579ff9df810c40c2eaafd28cc8d7c2c21c`. [Expo build](https://expo.dev/accounts/itzandrew/projects/kidssync/builds/80e24b05-dc46-472c-8fca-2fdaf8c66af7)
- [ ] After the publisher authorizes upload, test build 5 through TestFlight on a physical iPhone. With fictional calendars and test accounts, confirm that an invitee sees only the selected calendar, that a ban prevents new reads and edits, and that access to a separately shared calendar still works.
- [ ] Review the private-comment safeguards before resubmission. Build 5 offers reporting on the companion website and a calendar-owner ban. We have not verified a content filter or a recipient-facing block for an abusive owner. These are separate risks identified during our review. Apple’s November 29 message cited Guideline 2.1. [Apple’s user-generated content guideline](https://developer.apple.com/app-store/review/guidelines/#user-generated-content)
- [x] Prepare the [eight build 5 screenshots](../.github/app-store/build-5/en-US) from the exact build 5 source with fictional family data on the iPhone 16 Pro simulator. The numbered files preserve the approved order in both sizes, 1206 × 2622 and 1320 × 2868. All eight native capture checks passed. All 16 final PNGs matched the approved package hashes and passed dimension, RGB and opacity checks.
- [ ] Confirm the listing matches the final physically tested build, upload its screenshots to App Store Connect when authorized, select the build and update the private review Notes.
- [ ] Add the physical-iPhone recording to the private reviewer Notes and verify the link plays without a login.
- [ ] Resubmit after the outstanding items are resolved, then check Apple’s decision.

### Build 5 submission owners

| Owner | Deliverable | Completion check |
| --- | --- | --- |
| Set up Expo Go (release lead) | Coordinate the production calendar privacy fix, TestFlight handoff and submission decision. | With separate approval for each live action, verify the installed database rules, the build available to testers and the build selected for review. |
| Identify this | Prepare the eight approved screenshot designs from the build 5 source using fictional data. | Verify order, both iPhone sizes and all eight views against the candidate. Keep the build 4 originals. |
| Fix scrolling in this area | Prepare the owner and invitee test sheet for Andrew’s iPhone. | Cover two calendars under one owner, editor and viewer permissions, and loss of access to one calendar while the other still works. Record the build and results. |
| Polish KidsSync web calendar cues | Review reporting, filtering and blocking for shared comments. | Document what a recipient and owner can each do. Give the release lead a recommendation and identify any fix that requires a different binary. |
| Set up Expo Go and Build kids weekly schedule app | Draft and independently check the private reply to Apple and the physical-iPhone recording script. | Verify each screen label against build 5, identify third-party services and rights, and add the real recording link after filming. |
| Prevent text from squeezing | Test document import on its separate feature branch using the disposable iPhone simulator. | Save and reopen an activity and verify the responsible person and items. This later feature has its own test and push schedule. |
| Andrew and the publisher | Authorize production and TestFlight steps, then test and record the selected build on a real iPhone. | Send the recording privately for App Review. Have the release lead verify it plays without sign-in before resubmission. |

### Physical-iPhone recording guide

Wait for the corrected TestFlight candidate. Use a physical iPhone with the latest public iOS and show the version and build being submitted. The following labels were checked against build 4 and should be confirmed on its replacement. Use fictional names and activities. Have two controlled test accounts available for the sharing demonstration. Keep the reusable Apple reviewer account intact and keep passwords, inboxes and verification codes out of the recording.

1. Start at the iPhone Home Screen and launch KidsSync. Show **Set up my calendar**, complete the setup, and choose **Save & continue**. Show creation of a disposable account and a successful email/password sign-in.
2. As the calendar owner, create a fictional plan with a pickup time and packing item. Open **Calendar**, show the plan in **Day** or **Week**, then open its activity details.
3. Show the second test account’s shared comment. From **You → Open web calendar**, sign in to the companion website if prompted. Show **Report comment by email** or **Help → Report abusive behavior or content**. Open the draft, then cancel it.
4. Using the owner’s test account on the website, open **Share → People → Ban** for the test member. Describe it as a ban from that calendar. The iPhone membership action is **Family → People → Calendar access → Remove access**.
5. Finish on the iPhone signed into the disposable account. Open **You → Delete account**, enter its current password privately, acknowledge deletion and show the confirmation. Build 4 is free and has no paid flow to demonstrate.

## Previous candidate, build 3 (November 28, 2026)

Apple signing is configured. The exact tested calendar source at
`cfa7b8396db30f4959a25c1801da520c2ae1f483` produced signed iPhone version
**1.0.0 (3)**, EAS build
[`2081af11-cce7-4136-856c-989bd44a3b3a`](https://expo.dev/accounts/itzandrew/projects/kidssync/builds/2081af11-cce7-4136-856c-989bd44a3b3a),
which finished successfully at 22:19:18 UTC (2:19:18 PM Pacific).

The downloaded IPA passed normal macOS deep/strict code-signature verification.
Its bundle ID, version, device target, Apple team, explicit matching App Store
profile, non-debuggable entitlements and profile expiration were checked. The
archive SHA-256 is
`95168bb024b0b7ce5bb81649402236ec05b42ce76b020526c0e0a84b493a8e8f`.
Initial sandbox trust errors also affected an untouched Apple system app;
verification passed using the normal security service, without changing trust
or keychain settings. Local receipts are in `/private/tmp/kidssync-ipa-2081af11`.

Apple processed the authorized TestFlight upload of build 3. App Store Connect
records the publisher-confirmed encryption answer and the internal testing group
received this build. It was the first build selected for iOS version 1.0 under
Coding Minds, Inc. The English description, keywords, subtitle, Productivity category and
[public support URL](https://kid-sync-delta.vercel.app/support.html) were saved
and read back from the version draft.

The account-deletion migration and function are live on the shared production
project. A newly created QA account passed the password-confirmation, deletion
and cleanup checks. See [production verification](../supabase/functions/delete-account/README.md#production-verification).

## Verified setup (November 24, 2026)

- The supplied individual API key successfully read only Apple app `6838889267`,
  returning KidsSync, bundle ID `com.kidssync.app` and SKU `kidssync-ios-001`.
  This verifies app read access; publishing permissions are not yet proven by a
  live submission.
- Expo authenticated as `itzandrew`, and project creation/linking was confirmed
  by Expo. The production profile passed EAS CLI 27.11.0 schema validation.
- Generated native configuration reports version `1.0.0`, the expected owner,
  project and bundle IDs, no APNs entitlement and no background remote-notification
  mode. The store icon is 1024×1024 RGB without an alpha channel.
- All 906 repository tests and a fresh iOS bundle export passed. Local logs are
  `/private/tmp/kidssync-release-infra-tests-20261124.log` and
  `/private/tmp/kidssync-release-infra-ios-20261124.log`.
- After the publisher explicitly approved encrypted Expo storage, the existing
  individual key was assigned to this project's EAS Submit credentials through
  the official CLI. A fresh `eas submit:status` request used the saved Expo
  credential to read Apple's status for app `6838889267`; the TestFlight build
  list was empty. No build, upload, tester invitation or App Review submission
  was started.
- The manual build-and-upload workflow passed the official EAS CLI workflow
  validator. Its submission guard also passed isolated valid-scope and eleven
  invalid-scope checks. These checks do not execute the hosted workflow.
- The original private key remains outside Git. Initial distribution signing,
  a signed production build, TestFlight acceptance and public App Review
  submission are still pending. A JavaScript bundle export is not a signed App
  Store archive.

## One-time Expo setup

The configured project is `@itzandrew/kidssync`, owned by the personal account
selected by the publisher. Its EAS project ID is
`ffbe07cb-b90c-423c-9a27-39a1a3a5b585`. To check the active account/project:

```sh
npx eas-cli@latest login
npx eas-cli@latest whoami
npx eas-cli@latest project:info
```

The app's marketing version is `1.0.0` to match its App Store version. Its
1024×1024 RGB store icon is rendered from the existing vector logo with an opaque
background; the original branding is preserved. EAS will initialize its remote
iOS build number when the project is first configured; later production builds
increment it automatically.

## Apple credentials

Use the individual API key of an App Manager user restricted to KidsSync for
publishing. Individual keys inherit that user's app access and role; a team key
covers all apps on the Apple team. Keep the downloaded `.p8` outside this Git
repository, and never paste its contents into chat, command arguments or logs.

Configure the approved key through interactive iOS credentials setup:

```sh
npx eas-cli@latest credentials --platform ios
```

Select the production profile and follow the App Store Connect API-key prompts.
Choose the **individual** key type and provide its Key ID and local `.p8` path;
individual keys have no Issuer ID. EAS CLI 24.13.0 or newer supports this key type.
Do not replace the restricted key with a team-wide Admin key to work around a
signing error.

To check the individual key locally without sending it to Expo, run:

```sh
ASC_KEY_ID="YOUR_KEY_ID" ASC_PRIVATE_KEY_PATH="/absolute/path/to/key.p8" node scripts/check-app-store.cjs
```

This checks only KidsSync's pinned Apple app record using a short-lived token
restricted to that GET request. It does not upload, change metadata or prove
that the user has every permission needed to publish. The command prints only
verification status and the selected app's identity, never the key or token.

Initial distribution signing is separate: individual keys cannot use Apple's
provisioning endpoints. An authorized Apple team member must configure the
distribution certificate and matching App Store provisioning profile through EAS
or supply approved existing signing credentials. Enter Apple passwords and
verification codes only in the intended authentication flow, never in chat.

To configure production signing without starting a build, run from `mobile/`:

```sh
npx --yes eas-cli@27.11.0 credentials:configure-build --platform ios --profile production
```

Use the Apple team that owns `com.kidssync.app` (Coding Minds, Inc., team
`63R7WU94A2`). This interactive step may require the authorized team member's
Apple login and two-factor verification.

When configured for Expo Submit, the API key is stored on Expo's servers encrypted
at rest for reuse. Keep the key's destination and permissions explicit before
uploading it. See [Expo credential storage](https://docs.expo.dev/app-signing/security/)
and [Apple API-key setup](https://developer.apple.com/help/app-store-connect/get-started/app-store-connect-api/).

## Manual automated upload

The workflow in `.eas/workflows/ios-testflight.yml` has no automatic event
triggers. After initial signing credentials are configured, run from `mobile/`:

```sh
npx --yes eas-cli@27.11.0 workflow:validate ios-testflight.yml --non-interactive
npx --yes eas-cli@27.11.0 workflow:run ios-testflight.yml
```

It builds iOS with the production profile, then uploads that exact build to
KidsSync using the approved key stored in Expo. Before uploading, it checks the
owner, project, bundle ID, Apple app ID and build outputs. It explicitly disables
Expo's automatic TestFlight group setup. It does not request Beta App Review,
public App Review, groups or tester invitations. Existing Apple automatic
distribution settings remain independent; check them before the first run.

The hosted workflow has not run yet. Initial signing requires an authorized
Apple team member to configure a distribution certificate and provisioning
profile through the interactive credentials flow above. Individual submission
keys cannot perform that provisioning step. The workflow can use the resulting
stored signing credentials for later noninteractive builds.

## Separate build and upload commands

After project linking, version/icon preparation and signing configuration:

```sh
npx eas-cli@latest build --platform ios --profile production
```

Record the resulting build ID and confirm its bundle identifier and version.
Upload that exact build by replacing `BUILD_ID` below:

```sh
npx eas-cli@latest submit --platform ios --profile production --id BUILD_ID --no-auto-testflight-setup
```

The submission profile targets only app 6838889267. An upload goes to App Store
Connect for processing and TestFlight; public App Review submission/release is a
separate step. The command disables Expo's automatic TestFlight group setup.
Existing Apple automatic-distribution settings are independent; inspect those
before uploading if tester notifications are not intended.

Before recording a release as ready, test the signed build on a physical iPhone
and finish the required App Store listing, privacy disclosures, account deletion,
support information and reviewer access. Existing simulator and component checks
are recorded in [QA.md](QA.md); this scaffold is not proof of a successful signed
build, upload, physical-device test or App Review submission.

References: [Expo first build](https://docs.expo.dev/build/setup/),
[Expo iOS submission](https://docs.expo.dev/submit/ios/),
[workflow syntax and manual runs](https://docs.expo.dev/eas/workflows/syntax/),
[individual-key support](https://github.com/expo/eas-cli/releases/tag/v24.13.0).

## App Store screenshot preparation (November 28, 2026)

- [x] Finalize eight English screenshots in order: Week, Day, Pickups, Details,
  Sharing, Dashboard, Dark and Appearance.
- [x] Recapture all eight using the exact app source for iPhone **1.0.0 (4)**,
  commit `916f71180729b9424213f9895a7f9b2acfd5ed06`, EAS build
  `6da6afc6-c991-4bd7-a5be-d62b689678fb`. The later `b5206c8` commit changes
  only the public privacy page; the mobile runtime is unchanged.
- [x] Use fictional local demo records on a separate iPhone 16 Pro Simulator.
  These are actual native app components running through Expo Go, with only
  data and initial presentation state supplied by the capture fixture. Real
  accounts and production records were untouched.
- [x] Validate all sixteen final files: eight 1206×2622 PNGs and eight
  1320×2868 PNGs, RGB without alpha or transparency, with recorded SHA-256
  hashes. Check the ordered gallery, native framing and ZIP integrity.
- [x] Approve the selected screenshots for the en-US listing. All eight show
  build 4 features with fictional family data. Each selected file matched its
  manifest hash and the copy in the final ZIP.
- [x] Verify the uploaded set in the en-US version 1.0 draft. Apple reported
  `COMPLETE` for all eight 1320 × 2868 screenshots. Their order, dimensions,
  file sizes and checksums matched the approved files.

The publisher's local package is `kidssync-app-store-final-916f711-20261128`.
The approved ZIP has SHA-256 `dbf4ea0134ffc0441aefa052a8ba03231c911d1c1a84a94955d93b241c2678c2`.
Use `kidssync-final-8-app-store.zip` and the `selected/` folders in that package.
This set supersedes the earlier build 3 selected-eight exports; the original
20-candidate collection remains an archived design review, not the current
release asset set. Recheck these screenshots if the pictured app UI changes.

The count, PNG format and dimensions were checked against
[Apple's screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/).
The captions describe features visible in the app and make no guaranteed email,
push-notification or universal-sync claims. Apple review and acceptance remain
separate from local screenshot preparation.
