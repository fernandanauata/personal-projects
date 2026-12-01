# Audio to Text

A small local web app for transcribing entire M4A recordings on your Mac. Supports M4A, MP3, WAV, MP4, AAC, OGG, FLAC and WEBM.

## Quick start (Mac)

1. Install **Python 3.10 or newer** from https://www.python.org/downloads/ if you don't already have it.
2. Unzip the folder.
3. Double-click **start.command**. macOS may block an untrusted downloaded script. If it does, open Terminal and run:
   ```bash
   cd /path/to/m4a-transcriber
   bash start.command
   ```
4. A browser tab opens at **http://localhost:8501**.
5. Upload your `.m4a`, choose the language and accuracy, and click **Transcribe full recording**.
6. Copy the result or download TXT/SRT.

The first run installs Python dependencies and downloads the speech recognition model. This needs internet access and may take a while. After that, recordings are processed **locally** without uploading them to a third-party transcription API.

## Optional command-line launch

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

## Notes

- This transcribes speech into text rather than summarizing it. No maximum audio *duration* is imposed by the application, though very large files can require significant RAM/time. Streamlit's default upload limit is 200 MB.
- The *Balanced (small)* model is a sensible starting point; *medium* and *large-v3* can be slow on CPU.
- Transcription accuracy depends on recording quality, speakers talking over one another, accents and technical terms. Review important content.
- No speaker identification is provided.
- To stop the app, press `Control + C` in its Terminal window.
