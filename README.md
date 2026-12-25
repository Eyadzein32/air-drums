# Air Drums

Play a full drum kit in the air. Air Drums is a Windows game that follows your hands through a webcam, draws a drum kit over the picture, and plays real recorded drums when you hit them.

![Title screen](docs/title.jpg)

## What it does

- **Hand tracking:** both hands are followed live, with no gloves or markers. Hold two pens as sticks.
- **Hit strength:** a harder swing is louder and blends into a different recording of the drum.
- **Songs:** four original songs with falling notes, at 60%, 80% or 100% speed.
- **Your own songs:** add an audio file and the game finds the beat and writes a drum chart for it.
- **Lessons:** nine short lessons that wait for you, then repeat with a count.
- **Pedals:** Space bar, a USB pedal set to Space, or your feet on camera.
- **Hand controls:** point at a button and hold still to press it.

| Song | Lesson |
| --- | --- |
| ![Falling notes](docs/song.jpg) | ![First lesson](docs/lesson.jpg) |

## Play

You need 64-bit Windows 10 or 11 and a webcam. Download the installer from the [latest release](https://github.com/Eyadzein32/air-drums/releases/latest) and run it. It isn't code-signed, so Windows may show a warning: choose "More info", then "Run anyway".

Sit close enough that both hands are clearly visible, with good light. A camera shutter of 1/100 s or faster helps a lot.

## Run from source

Needs [Node.js](https://nodejs.org) 22 or later.

```
npm install
npm start        # run the game
npm run dist     # build the Windows installer into dist/
```

## How it works

| File | Job |
| --- | --- |
| `main.js` | Electron window; blocks all internet requests |
| `app/track.js` | Webcam, shutter control, stick position |
| `app/worker.js` | Hand tracking off the main thread. Each half of the picture gets its own hand finder, and blurred frames are bridged by following the hand's colour |
| `app/strike.js` | Turns movement into hits and loudness |
| `app/audio.js` | Drum samples and mixer |
| `app/songs.js`, `app/learn.js` | Songs and lessons, made with Web Audio |
| `app/analyze.js` | Finds the beat, kick and snare in any song |
| `app/air.js` | Hand controls for the menus |
| `tools/kit3d.py` | Blender script that models and renders the drum kit |

## Privacy

Everything runs on your PC. The camera picture is never saved or sent anywhere.

## Credits

See [CREDITS.md](CREDITS.md).
