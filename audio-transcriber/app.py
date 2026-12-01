"""Simple, private, local audio transcription app powered by faster-whisper."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

import streamlit as st
from faster_whisper import WhisperModel

st.set_page_config(page_title="Audio to Text", page_icon="🎙️", layout="centered")

st.markdown(
    """
    <style>
    .block-container { max-width: 780px; padding-top: 3rem; }
    h1 { letter-spacing: -0.035em; }
    .muted { color: #767676; }
    </style>
    """,
    unsafe_allow_html=True,
)

st.title("🎙️ Audio to Text")
st.write("Upload an audio file and get the **complete transcript**. Transcription happens on your computer.")

uploaded_file = st.file_uploader(
    "Choose an audio file",
    type=["m4a", "mp3", "wav", "mp4", "aac", "ogg", "flac", "webm"],
    help="M4A supported. The default maximum upload size is 200 MB.",
)

col1, col2 = st.columns(2)
with col1:
    model_size = st.selectbox(
        "Accuracy / speed",
        ["small", "base", "medium", "large-v3"],
        index=0,
        format_func=lambda m: {
            "base": "Fastest (base)",
            "small": "Balanced (small)",
            "medium": "More accurate (medium)",
            "large-v3": "Highest accuracy (large-v3)",
        }[m],
        help="Larger models require more memory and time; the first use downloads the selected model.",
    )
with col2:
    language_selection = st.selectbox(
        "Recording language",
        ["Auto detect", "English", "Portuguese", "Spanish", "French", "German", "Italian", "Japanese", "Korean", "Chinese"],
        index=0,
    )

language_codes = {
    "Auto detect": None,
    "English": "en", "Portuguese": "pt", "Spanish": "es", "French": "fr",
    "German": "de", "Italian": "it", "Japanese": "ja", "Korean": "ko", "Chinese": "zh",
}

include_timestamps = st.checkbox("Include timestamps in the transcript", value=False)


@st.cache_resource(show_spinner=False)
def get_model(name: str) -> WhisperModel:
    # CPU + int8 works on Apple Silicon and Intel Macs without special hardware setup.
    return WhisperModel(name, device="cpu", compute_type="int8")


def format_timestamp(seconds: float, srt: bool = False) -> str:
    ms = round(seconds * 1000)
    hours, remainder = divmod(ms, 3_600_000)
    minutes, remainder = divmod(remainder, 60_000)
    secs, milliseconds = divmod(remainder, 1000)
    separator = "," if srt else "."
    return f"{hours:02d}:{minutes:02d}:{secs:02d}{separator}{milliseconds:03d}"


def to_srt(segments: list[tuple[float, float, str]]) -> str:
    return "\n\n".join(
        f"{i}\n{format_timestamp(start, True)} --> {format_timestamp(end, True)}\n{text}"
        for i, (start, end, text) in enumerate(segments, start=1)
    ) + "\n"


if uploaded_file:
    st.audio(uploaded_file)
    st.caption(f"File: {uploaded_file.name} · {uploaded_file.size / (1024 * 1024):.1f} MB")

if uploaded_file and st.button("Transcribe full recording", type="primary", use_container_width=True):
    suffix = Path(uploaded_file.name).suffix.lower() or ".m4a"
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as audio:
            temp_path = audio.name
            uploaded_file.seek(0)
            while chunk := uploaded_file.read(1024 * 1024):
                audio.write(chunk)

        with st.spinner("Loading speech recognition model (first run may download it)…"):
            model = get_model(model_size)

        with st.spinner("Transcribing every part of the audio…"):
            result, info = model.transcribe(
                temp_path,
                language=language_codes[language_selection],
                beam_size=5,
                vad_filter=False,  # Don't silently skip quiet speech.
                condition_on_previous_text=True,
            )
            # The generator must be fully consumed before the spinner finishes.
            segments = [(s.start, s.end, s.text.strip()) for s in result if s.text.strip()]

        if not segments:
            st.warning("No speech was detected. Try a clearer recording or another language setting.")
        else:
            plain_text = " ".join(text for _, _, text in segments)
            timed_text = "\n".join(
                f"[{format_timestamp(start)}] {text}" for start, _, text in segments
            )
            st.session_state.transcript = timed_text if include_timestamps else plain_text
            st.session_state.plain_text = plain_text
            st.session_state.srt = to_srt(segments)
            st.session_state.transcript_filename = Path(uploaded_file.name).stem
            st.session_state.detected_language = info.language
    except Exception as exc:
        st.error(f"Transcription failed: {exc}")
        st.info("Check that your file contains audio, that your internet connection works for the initial model download, and that your Mac has enough free memory.")
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)

if "transcript" in st.session_state:
    st.success(f"Done! Detected language: {st.session_state.detected_language.upper()}")
    st.subheader("Full transcript")
    st.text_area("Transcript", value=st.session_state.transcript, height=360)
    name = st.session_state.transcript_filename
    st.download_button(
        "Download transcript (.txt)",
        data=st.session_state.transcript.encode("utf-8"),
        file_name=f"{name}-transcript.txt",
        mime="text/plain",
        use_container_width=True,
    )
    st.download_button(
        "Download subtitles (.srt)",
        data=st.session_state.srt.encode("utf-8"),
        file_name=f"{name}-subtitles.srt",
        mime="application/x-subrip",
        use_container_width=True,
    )
    st.caption("Tip: Select all text in the transcript box to copy it. Review names and specialized terms for accuracy.")

st.divider()
st.caption("Private by default: processing is local. The selected model is downloaded once on first use. No paid API key required.")
