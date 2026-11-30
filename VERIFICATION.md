# Test results

## Version 2.0.1 — comments and theme history

- Users can open the comments under a drawing, post a comment of up to 300 characters and delete their own comments.
- A new screen shows all drawings for the current theme from every day it was used.
- TypeScript check and 19 unit tests pass (new tests cover the theme history filter and comment validation).
- Tested in Chromium in demo mode: a second account commented on the first account's drawing. Empty comments can't be sent. The comment was still there after a restart, the first account could see it, and only its author could delete it.
- The theme history screen has unit tests but has not been tested by hand yet.
- Firebase rules were not changed. Not tested yet with live Firebase or on a real phone.

## Version 2.0.0

| Feature | What was checked | Status |
|---|---|---|
| Daily theme | Same UTC day for all users, 14 themes in a cycle, changes at midnight | Unit tests + browser test |
| Drawing | Smooth lines, colours, brush sizes, eraser | Tested in browser; touch on a real device not tested |
| Undo / clear | Undo the last stroke, clear with confirmation | Unit tests + browser test |
| Drafts | Saved per user, still there after reload | Tested in demo mode |
| Publishing and feeds | Drawing shows up in the main feed, profile and theme feed; deleting removes it everywhere | Tested with two users in demo mode |
| Firebase backend | Login and database rules | Rules tested with the Firebase Emulator (9/9); live Firebase not tested |
| TypeScript and tests | Strict TypeScript, 17 unit tests, 9 rules tests | All pass |
| Build | Web, Android and iOS JavaScript bundles exported | Pass (this is not an APK/IPA) |

## Not tested yet

- Building an APK/IPA and running on a real phone or tablet
- Touch gestures on a device
- A live Firebase project with several devices