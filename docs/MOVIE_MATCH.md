# Movie Match

Sign into Silo and select the profile whose library everyone can see. Open **Movie Match** from Home. Use a trusted home network. Windows must classify the network as private and allow Canapey to accept connections there. Phones need to reach the PC directly. Guest Wi-Fi with client isolation will prevent this.

## Hosting

In **Settings → Services**, select Silo, save the address and sign in inside Canapey. Press Home after choosing a profile. **Connected** means the active profile can read the movie catalog, even when it has no unfinished videos. If Movie Match asks you to sign in, **Open Silo** uses the saved address and Home retries Movie Match automatically.

1. Have 2–8 people scan the TV code, pick an avatar and enter a nickname. Keep the same browser tab to resume after locking the phone.
2. Choose a mode on the TV. Each person can skip the preferences or pick a mood and tap genres to cycle through preferred, excluded and neutral. Maximum length and finish time apply to the entire group. Finish time uses the PC clock at selection time and assumes immediate playback. Watched history belongs to the active Silo profile.
3. When everyone is ready, press OK on **Start voting**. The TV displays overall progress. To recover a seat, reopen the same tab. Removing a disconnected player mid-round resets voting. Back asks before ending an active session.
4. Choose **Play on Silo** on the TV. In Classic, **Save other picks** stores up to 50 content IDs locally per server. Saved movies appear in future lobbies when the active catalog includes them.

## Selection and voting

Canapey reads up to 1,000 movies through the active profile’s Silo v2 catalog. All exclusions and the shortest time limit apply before ranking. A missing runtime rules out a film when time is limited. Preferences, watchlist entries, rating and variety influence the order. The top 15 candidates receive a second check for an available edition. A film can still fail to play if the server goes offline or a file is missing. Posters, cast and YouTube trailer links depend on Silo metadata. Following a trailer link opens YouTube on the phone.

- **Quick Match** ends at the first unanimous yes or super like.
- **Classic** ranks unanimous choices first, followed by movies with at least one yes and only positive or maybe votes. A super like counts twice. No and already seen both exclude a title. Up to three finalists go to a private vote. Equal totals favor the higher ranked title.
- **Tournament** presents pairs. The most votes wins each duel, with the first seed winning ties. The winner rejoins the queue until one title remains. A single candidate uses a swipe round.

On a swipe card, move the poster right for yes, left for no, up for the single super like or down for maybe. Buttons provide the same actions. Undo remains available until the round advances. If there is no match, start another round and adjust preferences.

## Local connection

The main window starts a temporary HTTP and WebSocket listener on one private IPv4 interface. The QR fragment contains a random invitation key. A separate per-tab key restores a seat. Traffic is unencrypted, so use a trusted network and keep the code private. The server checks the WebSocket origin, host and invitation before accepting events. Individual votes stay off the TV display and other guests’ screens. The PC runs the game and can see the votes in memory. Phones receive card metadata and resized images without Silo credentials, file locations or access to launcher commands. Closing the room drops connections. The listener also expires if the launcher stops polling it.

## Verification

Run `pnpm run check` and `cargo fmt --manifest-path src-tauri/Cargo.toml --check`. Build the local test relay with `cargo build --manifest-path src-tauri/Cargo.toml --no-default-features --example movie_room_qa`. With Vite running and Playwright available on NODE_PATH, run `node scripts/qa-movie-match.cjs`. The test uses system Chrome, the real Rust relay on loopback, two isolated phone contexts, simulated launcher IPC and fixture responses to the Silo reader. A physical Windows check should also scan the QR from another device, suspend and resume a phone, launch a movie on a live server and return Home using a remote.
