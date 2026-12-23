# Tamedog

Your phone is the snowboard. Throw it, spin it, catch it: the game reads the
motion sensors, works out which snowboard trick that was, and prints it as a
ski poster of your own flight. On a computer, or if you would rather not throw a
phone, you flick the board on screen instead.

A tamedog is a real trick: a front flip over the nose. The dog on the board is
named after it. Or it is named after him.

## Play it

Any static web server will do. There is no build step.

    cd tamedog
    python3 -m http.server 8000

Flicking works straight away at `http://localhost:8000`. Phones only hand over
their motion sensors on an `https` page, so to throw, put the folder on any
https host and open it in Safari or Chrome.

| | Throwing | Flicking |
| --- | --- | --- |
| Start a trick | Throw the phone, screen up | Swipe the board, or hold a key and let go |
| Flip | Flick an edge or an end up | Swipe through the middle, or an arrow key |
| Spin | Turn it like a steering wheel | Swipe across an end, or A and D |
| Land | Catch it screen up | Tap when it comes round level, or press space |
| Grab | Catch with a finger on an edge | Land by tapping an edge, or with an arrow key |

**Throw it over something soft, and keep it low.** Height never scores.

## Modes

- **Free Ride** teaches one trick at a time and tells you what to change.
- **Park Lap** is eight jumps. New tricks build flow, repeats lose value, and
  the last jump counts double. Send the finished lap to a friend as a link.
- **Last Chair** ends after three bails, while easier trails close behind you.
- **S.N.O.W.** is a match-my-trick duel against the dog, or two people sharing
  a phone.

There are 71 tricks in the book, eight grabs, switch riding, boards and skies to
earn, and three new jobs a day. Everything stays on the device: no account, no
tracking, no money. It installs to the home screen and plays offline.

## How it is put together

    src/core/      quaternions, the flight detector, trick naming, a throw simulator
    src/game/      scoring, S.N.O.W. and the dog, daily jobs, challenge codes
    src/input/     turning real throws and swipes into the same kind of jump
    src/modes/     the one screen that runs every mode
    src/scene/     the mountain, the board, the poster (three.js)
    src/platform/  saves, sound, vibration, sharing, screen rotation
    src/ui/        everything else you can see

The detector looks for free fall. A tumbling phone does not read zero, because
its sensor swings round the centre, so the detector fits that swing and accepts
only motion that a falling body could make. The trick comes from the rotation
between hands, never from how high the phone went.

## Checks

    node --test "tests/*.test.mjs"     # rules, naming, detector, files
    node tests/browser/play.cjs        # plays the game in Chromium (needs Playwright)
    node tools/montecarlo.mjs          # thousands of simulated throws

The browser tests throw a phone modelled as a rigid body, with sensor noise and
lag. That is a good stand-in, not a phone.

## Releasing

    node tools/stamp.mjs               # new files, new version for offline players

Players keep a whole version for playing offline and swap it for the next one as
a set. The stamp in `sw.js` is what tells them there is a next one, and a test
fails if you forget it. Once the game has an address of its own, put the full
address in front of `assets/icons/social.jpg` in `index.html`, or links to it
will have no picture.

## Thanks

[three.js](https://threejs.org) (MIT), [Anybody](https://github.com/Etcetera-Type-Co/Anybody)
and [Barlow](https://github.com/jpt/barlow) (SIL Open Font Licence). Licences are
beside the files. The mountain, the dog, the boards and the sounds were made for
this game.
