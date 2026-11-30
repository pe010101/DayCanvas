# Manual testing

1. In demo mode, create the user Alice and draw a smooth stroke with the mouse or a finger.
2. Change the colour and brush size and draw a second stroke. "Undo" should remove only the second stroke.
3. Press "Clear canvas" and cancel: the drawing stays. Confirm: the canvas is cleared.
4. Draw something, give it a title and save the draft. Reload the app, log in if needed and open the editor: the title and the drawing are still there.
5. Publish the drawing. Check that it appears in the main feed, in the profile and on the "Theme of the day" screen. The draft is cleared after publishing.
6. Log out and create the user Bob. Alice's drawing is visible in the main feed and in the theme feed, but not in Bob's profile. Bob can't delete Alice's drawing. Publish a drawing as Bob: the main feed now shows both authors.
7. Restart the app: the account and drawings are still there. Delete your own drawing (with confirmation): it disappears from all screens.
8. As Bob, open the comments under Alice's drawing and post a comment. An empty comment can't be sent. Only Bob can delete his comment.
9. On the "Theme of the day" screen, press "All works for this theme". Drawings from earlier days with the same theme are listed too, but drawings for other themes are not.
10. In a test browser, move the clock past midnight UTC: the theme and date change. An unfinished draft keeps its original theme; clearing it switches to the new theme. Don't change your computer's system clock.
11. On a real Android or iOS device, check touch drawing, that the page doesn't scroll while drawing, restarting the app and the day change after the app was in the background. (Not done yet.)
12. After connecting Firebase, repeat these steps on two devices. (Not done yet.)