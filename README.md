# 🧠 NeuroAI

**Webcam and mouse-based indicators of attention and stress, for yourself or for a whole video call.**

Built for the Neuroscience + AI Hackathon on Devpost.

> ⚠️ NeuroAI shows **indicators, not diagnoses**. Webcam signals are indirect proxies for attention and stress, not direct measurements of brain activity.

## What it does

NeuroAI runs in the browser and has two modes.

**Self Mode (webcam + mouse)**
- Tracks 468 facial landmarks plus iris landmarks in real time (MediaPipe Face Mesh)
- Estimates attention from head direction, gaze and eye closure
- Estimates blink rate and drowsiness using Eye Aspect Ratio (EAR)
- Estimates approximate emotion and camera-based stress from brow tension, mouth shape and head movement
- Estimates mouse-based stress from cursor jitter and rage-clicks
- Plots Attention, Camera Stress and Mouse Stress live (Chart.js)
- Suggests a break or breathing exercise when thresholds are crossed
- A short calibration records your neutral baseline, and scores are measured as deviation from it

**Class Mode (video calls)**
- Captures any shared tab or window (Google Meet, Zoom, Discord, Teams, etc.) using the browser's screen-capture API
- Detects up to 15 faces, draws a green or red box on each, and shows a class-wide average engagement score
- Meant for aggregate engagement only, and only with the informed consent of all participants

## Neuroscience + AI connection

| Signal | Neuroscience basis | How we measure it |
|---|---|---|
| Blink rate / eye closure | Changes with cognitive load and fatigue | EAR from eye landmarks |
| Gaze / head direction | Proxy for visual attention | Iris position, yaw, pitch |
| Brow tension | Linked to effort and stress | Brow-gap landmarks |
| Mouse jitter / rage-clicks | Motor signs of frustration | Cursor speed variability, click bursts |

The AI component is a neural-network face-landmark model (MediaPipe Face Mesh). Its output is converted into features and combined into personalized scores.

## Privacy

- All analysis runs **locally in your browser**
- No video is uploaded, recorded or stored
- Class Mode requires the informed consent of everyone on the call

## Tech stack

Python (Flask), JavaScript, MediaPipe Face Mesh, Chart.js, HTML/CSS

## Project structure

```
NeuroAI/
├── App.py
├── requirements.txt
├── static/
│   ├── script.js      # Self Mode
│   ├── class.js       # Class Mode
│   └── Style.css
└── templates/
    └── Index.html
```

## Run it locally

1. Install Python 3.9+ and Google Chrome (or Edge).
2. Install dependencies:
   ```
   pip install -r requirements.txt
   ```
3. Start the server:
   ```
   python App.py
   ```
4. Open **http://127.0.0.1:5000** in **Chrome or Edge** (not an embedded editor browser, because screen capture won't work there).

**Self Mode:** click *Start Camera*, allow camera access, and look straight at the screen for a few seconds while it calibrates.

**Class Mode:** open your video call in another tab, click *Share Video Call*, choose the tab or window, and go to that tab so the video keeps updating. Gallery view with 4 to 9 people works best.

An internet connection is needed on first load for the MediaPipe and Chart.js libraries (loaded from a CDN).

## Limitations

- Scores come from hand-designed rules, not a trained model
- Not validated against EEG or on a large dataset
- Accuracy drops with poor lighting, glasses, small video tiles and large calls
- Emotion labels are approximate
- Class Mode measures head direction and eye openness, not true attention

## Future work (proposed, not built)

1. **EEG validation:** compare webcam scores with EEG alpha/beta band power
2. **Trained neural model:** an LSTM or 1D-CNN on labeled focused vs. distracted recordings
3. **rPPG:** heart-rate-based stress from facial color changes
4. **Better Class Mode:** per-face emotion and blink features, plus a session dashboard
5. **Real-world testing** with consenting volunteers, including bias and fairness checks

## Ethics

Analyzing people on video calls is sensitive. Please use Class Mode only with the knowledge and consent of all participants, and never use the output to diagnose, rank or penalize individuals.

## Built with

Created with the help of AI coding assistants (Claude and GitHub Copilot).

## License

MIT
