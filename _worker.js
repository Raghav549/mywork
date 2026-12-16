```javascript
/**
 * MileyMusic — Edge-rendered, 100% client-side audio matrix
 * Single-file Cloudflare Worker (_worker.js) — no dependencies.
 */

const CONFIG = {
  DOMAIN: "mileymusic.space",
  SITE_NAME: "MileyMusic",
  DIRECT_SMARTLINK_URL: "https://uplcm.com/4/12508332", // Validated single URL
  ADSENSE_CLIENT_ID: "ca-pub-XXXXXXXXXXXXXXXX",
  ADSENSE_SLOT_HEADER: "1234567890",
  ADSENSE_SLOT_FOOTER: "0987654321",
  CONTACT_EMAIL: "support@mileymusic.space",
  // Extras (non-breaking):
  ARBITRAGE_ENABLED: true,
  SECONDARY_DELAY_MS: 45000
};

const BASE = "https://" + CONFIG.DOMAIN;
const ADS_ON = !/X{8}/.test(CONFIG.ADSENSE_CLIENT_ID);

/* ───────────────────────── TOOL REGISTRY ───────────────────────── */

const P = (id, label, min, max, step, def, unit, o) =>
  Object.assign({ id, label, min, max, step, def, unit: unit || "" }, o || {});

const EQ_F = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

const TOOLS = [
  {
    slug: "boost-bass", name: "Bass Booster", spec: "Low-shelf +0 to +24 dB @ 200 Hz",
    sub: "Add punch and sub-weight to any track with a parametric low-shelf filter.",
    mech: "The bass booster inserts a second-order low-shelf biquad at the corner frequency (200 Hz by default). Every PCM sample passes through the filter's difference equation, so frequencies below the corner are lifted by the chosen gain while mids and highs stay untouched, restoring weight that small speakers and earbuds lose.",
    math: "A low-shelf with gain G dB has linear amplitude factor A = 10^(G/40). The analogue prototype H(s) = A·(s² + (√A/Q)s + A) / (A·s² + (√A/Q)s + 1) is mapped to the digital domain with the bilinear transform s = 2fs(1 − z⁻¹)/(1 + z⁻¹), which yields the five biquad coefficients b0–b2 and a1–a2 used by the filter.",
    tip: "Boosts above +12 dB can push peaks past full scale; lower the gain or run the Audio Normalizer afterwards.",
    params: [P("gain", "Bass gain", 0, 24, 0.5, 9, "dB"), P("freq", "Corner frequency", 60, 300, 5, 200, "Hz")]
  },
  {
    slug: "make-8d-audio", name: "8D Audio Maker", spec: "0.2 Hz LFO auto-panner",
    sub: "Make music orbit your head with an automated stereo panning oscillator.",
    mech: "An 8D effect makes music seem to travel around your head. A low-frequency oscillator (default 0.2 Hz, one full left-right-left cycle every five seconds) drives a stereo panner, so each sample's left and right gains change continuously. The resulting interaural level differences are interpreted by the brain as movement.",
    math: "The pan position is p(t) = D·sin(2π·f_lfo·t) with depth D ∈ [0, 1]. Equal-power gains g_L = cos((p + 1)π/4) and g_R = sin((p + 1)π/4) satisfy g_L² + g_R² = 1, so perceived loudness stays constant while the stereo image travels. Headphones are required for the illusion to work.",
    tip: "Use headphones; loudspeakers collapse the interaural cues that create the rotating effect.",
    params: [P("rate", "LFO rate", 0.05, 1, 0.05, 0.2, "Hz"), P("depth", "Pan depth", 10, 100, 1, 100, "%")]
  },
  {
    slug: "vocal-remover", name: "Vocal Remover", spec: "L − R phase-inversion matrix",
    sub: "Strip centre-panned vocals to create karaoke and instrumental versions.",
    mech: "Most studio mixes place the lead vocal dead-centre, meaning identical samples in the left and right channels. Subtracting one channel from the other cancels everything identical in both, leaving instruments panned off-centre. A low-passed mid signal can be mixed back to restore the kick and bass that were also cancelled.",
    math: "The output is y[n] = (L[n] − R[n]) / 2, equivalent to inverting the phase of the right channel (a 180° rotation, e^{jπ} = −1) and summing. Any component with L = R sums to exactly zero, giving theoretically infinite attenuation of perfectly centred content.",
    tip: "Works best on stereo studio recordings; reverb tails and stereo-widened vocals partly remain. Mono files cannot be processed.",
    params: [P("bass", "Bass retention", 0, 100, 1, 40, "%")]
  },
  {
    slug: "volume-booster", name: "Volume Booster", spec: "Linear gain up to 500%",
    sub: "Amplify quiet recordings with a high-gain linear multiplier.",
    mech: "The volume booster multiplies every PCM sample by a constant gain factor. A setting of 200% doubles amplitude (+6.02 dB) and 500% multiplies it by five (+13.98 dB). Multiplication happens on 32-bit floats, so nothing clips until the final 16-bit export, where a soft knee tames any overs.",
    math: "Gain in decibels is G = 20·log10(g). Doubling amplitude adds 6.02 dB, and perceived loudness roughly doubles every 10 dB. Samples that exceed ±1.0 are compressed with a tanh soft knee above 0.9 full scale instead of being hard-clipped, which reduces odd-harmonic harshness.",
    tip: "Quiet recordings with a low noise floor boost cleanly; noisy recordings raise their noise by the same amount.",
    params: [P("gain", "Gain", 100, 500, 5, 200, "%")]
  },
  {
    slug: "pitch-shifter", name: "Pitch Shifter", spec: "±12 semitones via resampling",
    sub: "Transpose audio up or down by musical half-steps.",
    mech: "The pitch shifter reads the sample buffer at a different rate than it was recorded, using linear interpolation between neighbouring samples. Reading faster raises every frequency and shortens the clip; reading slower lowers pitch and lengthens it, exactly like changing the speed of a turntable.",
    math: "One semitone is a frequency ratio of 2^(1/12) ≈ 1.05946. Shifting by n semitones scales the playback rate by r = 2^(n/12) and moves every spectral component from f to r·f, while duration scales by 1/r. Use the Tempo Changer when you need timing changes without pitch changes.",
    tip: "At ±12 semitones the length halves or doubles, and vocal formants shift too, so extreme settings sound chipmunk-like or gravelly.",
    params: [P("semi", "Semitones", -12, 12, 1, 2, "st")]
  },
  {
    slug: "slowed-reverb", name: "Slowed + Reverb Maker", spec: "0.8× speed + Schroeder reverb",
    sub: "Create dreamy slowed and reverb edits with an in-browser comb/all-pass reverberator.",
    mech: "Slowed + reverb first resamples the track to 0.8× speed, lowering pitch by about 3.9 semitones, then feeds it through a Schroeder reverberator: four parallel feedback comb filters create dense echoes and two series all-pass filters diffuse them into a smooth tail.",
    math: "A feedback comb filter y[n] = x[n − D] + g·y[n − D] has resonant peaks every fs/D hertz and decay time RT60 = −3·D / (fs·log10 g). An all-pass y[n] = −g·x[n] + x[n − D] + g·y[n − D] has a flat magnitude response and only smears phase. A speed of 0.8 equals 12·log2(0.8) ≈ −3.86 semitones.",
    tip: "Raise the wet mix for a cathedral feel; lower the room size to keep vocals intelligible.",
    params: [P("speed", "Speed", 0.6, 1, 0.01, 0.8, "×"), P("wet", "Reverb mix", 0, 80, 1, 35, "%"), P("room", "Room size", 50, 90, 1, 78, "%")]
  },
  {
    slug: "nightcore-maker", name: "Nightcore Maker", spec: "1.25× speed + proportional pitch",
    sub: "Speed songs up with proportional pitch lift for the classic nightcore sound.",
    mech: "Nightcore speeds a track up and lets the pitch rise with it. The engine resamples at 1.25× by default, raising pitch by 3.86 semitones and shortening the song by 20%, which produces the energetic, high-tempo sound the genre is known for.",
    math: "With playback ratio r = 1.25 every frequency becomes f′ = r·f, so a 440 Hz note moves to 550 Hz (a major third). The new length is N′ = N / r, and the pitch change in cents is 1200·log2(r) ≈ 386 cents.",
    tip: "Try 1.15–1.35×; beyond 1.5× vocals become hard to understand.",
    params: [P("speed", "Speed", 1, 1.75, 0.01, 1.25, "×")]
  },
  {
    slug: "reverse-audio", name: "Reverse Audio", spec: "Time-reversed sample array",
    sub: "Play any sound backwards for risers, swells and creative transitions.",
    mech: "Reverse audio reads the PCM array from the last sample to the first. Every channel buffer is reversed with a typed-array reverse(), so attacks become swells and decays become sudden onsets — a staple of cinematic risers and psychedelic production.",
    math: "Time reversal maps x[n] to x[N − 1 − n]. In the frequency domain the magnitude spectrum is unchanged while the phase is conjugated: X(ω) → X*(ω)·e^{−jω(N−1)}. The sound keeps its tone colour but its envelope is mirrored.",
    tip: "Trim the file first if you only need a short phrase; reversed reverb tails make excellent pre-delay swells.",
    params: []
  },
  {
    slug: "audio-trimmer", name: "Audio Trimmer", spec: "Sample-accurate start/end slicing",
    sub: "Cut audio to an exact start and end time directly in memory.",
    mech: "The trimmer converts start and end times to sample indices, s = round(t·fs), and copies that range of each channel into a new Float32Array. Because slicing happens on raw PCM, cuts are sample-accurate and nothing is re-encoded. A 5 ms fade at each edge prevents clicks.",
    math: "A segment of T seconds at fs Hz holds N = T·fs samples per channel. An abrupt cut at a non-zero sample creates a step discontinuity whose spectrum decays only at 6 dB per octave, which is heard as a click; a short fade reduces this to inaudible levels.",
    tip: "Set the end marker slightly after the last transient to keep the natural decay.",
    params: [P("start", "Start", 0, 600, 0.01, 0, "s", { dur: 1 }), P("end", "End", 0, 600, 0.01, 30, "s", { dur: 1 })]
  },
  {
    slug: "wav-to-mp3", name: "WAV to MP3 Prep (Lossless Transcode)", spec: "Lossless 16-bit PCM normalisation",
    sub: "Clean any source into canonical 16-bit PCM, ready for your MP3 encoder.",
    note: "Heads-up: this zero-dependency build does not include an MP3 bitstream encoder, so the download is a lossless 16-bit WAV. Encode it once, as the final step, with LAME or FFmpeg.",
    mech: "This tool decodes a WAV (or any browser-readable audio) into 32-bit float PCM and re-quantizes it to canonical 16-bit WAV. It is the lossless first stage of an MP3 workflow: the cleaned PCM can be fed to any MP3 encoder without extra generation loss. A bundled MP3 bitstream encoder is not included, so the downloaded file is WAV.",
    math: "MP3 (MPEG-1 Layer III) splits audio into 576-line MDCT frames and discards components below the psychoacoustic masking threshold; file size ≈ B·T / 8 bytes for bitrate B and duration T. A 128 kbps MP3 is about 11:1 smaller than 1,411 kbps CD-quality PCM (44.1 kHz × 16 bit × 2 channels).",
    tip: "Always encode to MP3 from the lossless file, never from another MP3.",
    params: []
  },
  {
    slug: "mp3-to-wav", name: "MP3 to WAV Converter", spec: "16-bit uncompressed linear PCM",
    sub: "Decode MP3 into uncompressed 16-bit PCM WAV for editing and mastering.",
    mech: "The converter hands your MP3 to the browser's native decoder, which reconstructs PCM from the MPEG Layer III bitstream through Huffman decoding, requantization and an inverse MDCT with polyphase synthesis. The samples are then written into a RIFF WAV container, introducing no new loss.",
    math: "Uncompressed size = fs × bits × channels × T / 8. A three-minute stereo clip at 44.1 kHz and 16 bits is 44,100 × 2 × 2 × 180 ≈ 31.8 MB. Conversion does not restore data discarded by the original MP3 encoder; it only stores the decoded result without further loss.",
    tip: "Use the WAV for editing in a DAW, where repeated saves would otherwise degrade an MP3.",
    params: []
  },
  {
    slug: "audio-normalizer", name: "Audio Normalizer", spec: "Peak normalization to 0.0 dBFS",
    sub: "Raise the loudest peak to full scale without changing dynamics.",
    mech: "Peak normalization scans every sample of every channel for the maximum absolute value, then multiplies the whole waveform by a single gain so that the peak lands exactly on the chosen ceiling. Relative dynamics are preserved because the gain is constant.",
    math: "gain = 10^(C/20) / max|x[n]|, where C is the ceiling in dBFS. A file peaking at 0.5 (−6.02 dBFS) normalised to 0 dBFS receives gain 2.0 (+6.02 dB). Peak normalization is not loudness normalization: LUFS measures perceived level using K-weighting and gating.",
    tip: "Choose a ceiling of −0.3 to −1 dB when the file will later be encoded to a lossy format, to avoid inter-sample peaks.",
    params: [P("ceil", "Peak ceiling", -6, 0, 0.1, 0, "dBFS")]
  },
  {
    slug: "high-pass-filter", name: "High-Pass Filter", spec: "12 dB/oct high-pass @ 300 Hz",
    sub: "Remove rumble, wind noise and muddy low end below a cutoff frequency.",
    mech: "A high-pass filter attenuates content below the cutoff, removing rumble, mic-stand thumps, wind noise and muddy low end. The implementation is a second-order Butterworth-style biquad (Q = 0.7071) with a 12 dB-per-octave slope.",
    math: "The analogue prototype is H(s) = s² / (s² + (ω0/Q)s + ω0²) with ω0 = 2πfc. At fc the response is −3 dB; one octave lower it is about −12 dB. The bilinear transform with frequency pre-warping places the digital cutoff at the exact requested frequency.",
    tip: "Start at 80–120 Hz for voices; 300 Hz gives a telephone-like thin sound.",
    params: [P("cut", "Cutoff", 100, 1000, 5, 300, "Hz")]
  },
  {
    slug: "low-pass-filter", name: "Low-Pass Filter", spec: "Gentle cut above 5 kHz (warm Lo-Fi)",
    sub: "Tame harsh treble and hiss, or create a warm muffled lo-fi tone.",
    mech: "A low-pass filter lets bass and mids pass while rolling off treble, taming harshness, sibilance and hiss or creating a warm, muffled lo-fi tone. A second-order biquad at 5,000 Hz is applied by default.",
    math: "H(s) = ω0² / (s² + (ω0/Q)s + ω0²). Content above fc falls at 12 dB per octave. With a 5 kHz cutoff at fs = 44.1 kHz there is a 17 kHz guard band below the 22.05 kHz Nyquist limit, so the filter itself introduces no aliasing.",
    tip: "Lower the cutoff toward 2–3 kHz for a vintage radio effect.",
    params: [P("cut", "Cutoff", 1000, 12000, 50, 5000, "Hz")]
  },
  {
    slug: "10-band-equalizer", name: "10-Band Equalizer", spec: "10 octave-spaced BiquadFilter bands",
    sub: "Shape tone with a graphic EQ built from a cascade of biquad filters.",
    mech: "The graphic equalizer cascades ten biquad filters centred on octave frequencies from 31 Hz to 16 kHz: a low shelf at the bottom, a high shelf at the top and eight peaking bells in between. Each slider sets that band's gain from −12 to +12 dB.",
    math: "A peaking filter has the normalised response H(s) = (s² + s·A/Q + 1) / (s² + s/(A·Q) + 1) with A = 10^(G/40). Octave spacing doubles the centre frequency each band (f_k ≈ 31.25·2^k Hz). Cascading multiplies magnitude responses, so overlapping boosts add in decibels.",
    tip: "Cut before you boost: removing a problem frequency usually sounds cleaner than lifting everything else.",
    params: EQ_F.map((f, k) => P("b" + k, f >= 1000 ? f / 1000 + " kHz" : f + " Hz", -12, 12, 0.5, 0, "dB"))
  },
  {
    slug: "stereo-panner", name: "Stereo Panner", spec: "Static L/R balance",
    sub: "Position audio anywhere in the stereo field with a fixed balance control.",
    mech: "The panner applies fixed gains to the left and right channels to move the stereo image. Mono sources are duplicated to two channels first, so a mono file can be positioned anywhere across the field.",
    math: "With balance b ∈ [−1, 1], g_L = min(1, 1 − b) and g_R = min(1, 1 + b). At b = −1 the right channel is silent while the left stays at unity gain. The inter-channel level difference ΔL = 20·log10(g_L/g_R) dB is the main cue for horizontal localisation, alongside time-of-arrival differences below about 1.5 kHz.",
    tip: "Small offsets of 10–30% are usually enough to separate layered instruments.",
    params: [P("pan", "Balance (L ← → R)", -100, 100, 1, 0, "%")]
  },
  {
    slug: "noise-gate", name: "Noise Gate", spec: "Threshold-based silence suppressor",
    sub: "Silence hiss, hum and room tone between phrases.",
    mech: "The noise gate monitors signal level with a peak envelope follower; when the envelope falls below the threshold, gain is smoothly ramped toward zero, silencing hiss, hum and room tone between phrases. When speech or music rises above the threshold the gate reopens within about three milliseconds.",
    math: "Threshold in linear terms is T = 10^(dB/20); −45 dBFS ≈ 0.0056. The envelope e[n] = max(|x[n]|, α·e[n − 1]) decays with α = exp(−1/(fs·τ)). Gain smoothing g[n] = g[n − 1] + k·(target − g[n − 1]) prevents zipper noise and clicks when the gate toggles.",
    tip: "Set the threshold just above the noise floor; too high a value chops quiet word endings.",
    params: [P("thr", "Threshold", -80, -10, 1, -45, "dB"), P("rel", "Release", 20, 500, 10, 120, "ms")]
  },
  {
    slug: "audio-compressor", name: "Audio Compressor", spec: "−24 dB threshold, 4:1 ratio",
    sub: "Even out loud and quiet passages with a dynamic range compressor.",
    mech: "The dynamics compressor narrows the gap between loud and quiet parts. Whenever the signal exceeds the threshold, gain reduction is applied according to the ratio. The browser's native DynamicsCompressorNode implements a soft-knee design with attack and release smoothing.",
    math: "Above threshold T the static curve is y = T + (x − T)/R in dB. With T = −24 dB and R = 4:1, a peak at 0 dB leaves at −24 + 24/4 = −18 dB, an 18 dB gain reduction. Attack is 3 ms and release 250 ms in this implementation.",
    tip: "Use a 1–3 dB output gain afterwards to compensate for the level lost to compression.",
    params: [P("thr", "Threshold", -60, 0, 1, -24, "dB"), P("ratio", "Ratio", 1, 20, 0.5, 4, ":1"), P("out", "Output gain", 0, 12, 0.5, 0, "dB")]
  },
  {
    slug: "mono-downmixer", name: "Mono Downmixer", spec: "(L + R) / 2 channel averaging",
    sub: "Collapse stereo to mono for compatibility and smaller files.",
    mech: "The downmixer averages all channels sample by sample into a single-channel file, which halves file size and guarantees compatibility with mono PA systems, phone speakers and voice assistants.",
    math: "m[n] = (L[n] + R[n]) / 2. Components identical in both channels keep full amplitude, while out-of-phase components cancel; if L = −R the result is silence. Check the phase correlation ρ = ΣL·R / √(ΣL²·ΣR²): values near +1 downmix safely.",
    tip: "If the mono result sounds thin, the stereo file likely has phase problems.",
    params: []
  },
  {
    slug: "lofi-chill-maker", name: "Lo-Fi Chill Maker", spec: "Bitcrusher + 3 kHz low-pass",
    sub: "Turn clean tracks into dusty lo-fi chill-hop with a bitcrusher and low-pass.",
    mech: "The lo-fi maker degrades fidelity deliberately: sample-and-hold downsampling lowers the effective sample rate, requantization reduces bit depth, and a 3 kHz low-pass removes the brittle highs left by aliasing, resulting in a dusty, tape-like chill-hop tone.",
    math: "Holding every D-th sample gives an effective rate fs/D (44.1 kHz with D = 4 → 11.025 kHz, Nyquist 5.5 kHz). Requantizing to b bits gives an SNR of about 6.02·b + 1.76 dB; 8 bits ≈ 49.9 dB. Aliasing products fold around fs/(2D) and are partly masked by the low-pass.",
    tip: "Combine 8 bits, ×4 downsampling and 3 kHz for the classic sound; add slowed-reverb afterwards.",
    params: [P("bits", "Bit depth", 4, 12, 1, 8, "bit"), P("down", "Downsample factor", 1, 12, 1, 4, "×"), P("cut", "Low-pass", 1500, 6000, 50, 3000, "Hz")]
  },
  {
    slug: "extract-audio-video", name: "Extract Audio from Video", spec: "Video audio demux via decodeAudioData",
    sub: "Pull the soundtrack out of MP4, WebM or MOV video without uploading it.",
    mech: "Modern browsers can demux the audio track of common video containers (MP4 with H.264 + AAC, WebM, MOV) when the file is passed to decodeAudioData. MileyMusic reads the video into memory, decodes only the audio stream to PCM and discards the picture, giving you a standalone WAV soundtrack without uploading a single frame.",
    math: "Video audio is typically AAC at 128–256 kbps and 48 kHz. Decoding yields N = fs·T samples per channel; a ten-minute 48 kHz stereo track becomes 48,000 × 2 × 2 × 600 = 115.2 MB of 16-bit PCM, so large videos need free RAM.",
    tip: "If decoding fails, the container uses a codec your browser lacks (for example AC-3); try Chrome or Edge.",
    params: []
  },
  {
    slug: "ringtone-cutter", name: "Ringtone Cutter", spec: "30-second window slice with fades",
    sub: "Cut the best 30 seconds of a song into a phone-ready ringtone.",
    mech: "The ringtone cutter selects a window starting at your chosen second (30 seconds by default, the limit most phones accept), applies a short fade-in and fade-out to avoid clicks, and exports the clip as WAV.",
    math: "Window length N = L·fs; with a linear fade of F seconds, gain ramps w[n] = n/(F·fs) at the start and mirrors at the end. A 30-second stereo 16-bit 44.1 kHz WAV weighs about 5.3 MB.",
    tip: "If your phone needs M4R or MP3, convert the WAV with your phone's own tools after cutting.",
    params: [P("start", "Start", 0, 600, 0.01, 0, "s", { dur: 1 }), P("len", "Length", 5, 40, 1, 30, "s"), P("fade", "Fade in/out", 0, 3, 0.1, 0.5, "s")]
  },
  {
    slug: "tempo-changer", name: "Tempo Changer", spec: "Pitch-preserving WSOLA time-stretch",
    sub: "Speed up or slow down audio without changing its pitch.",
    mech: "Unlike resampling, tempo change keeps pitch constant. The engine slices audio into overlapping 2,048-sample Hann-windowed frames, picks each source frame at a rate-scaled hop and uses a cross-correlation search (WSOLA) to align waveform phase before overlap-adding the frames.",
    math: "With stretch factor α = tempo/100 the analysis hop is Ha = α·Hs, where the synthesis hop is Hs = 512. Frames are summed with window normalisation Σw[n − kHs]. Cross-correlation r(δ) = Σ x[p + δ + i]·x[q + i] over ±256 samples finds the lag that avoids phase cancellation.",
    tip: "Stay within 70–140% for transparent results; extreme factors add phasey artifacts on transients.",
    params: [P("tempo", "Tempo", 50, 200, 1, 115, "%")]
  },
  {
    slug: "subwoofer-enhancer", name: "Subwoofer Enhancer", spec: "60 Hz resonant peaking filter",
    sub: "Add chest-rattling sub energy with a narrow resonant peak at 60 Hz.",
    mech: "The subwoofer enhancer places a narrow peaking filter at 60 Hz, the fundamental region of kick drums and 808 bass, adding energy where small drivers fall short. A Q of 1.4 keeps the boost focused rather than muddy.",
    math: "The −3 dB bandwidth of a peaking filter is BW = f0/Q ≈ 43 Hz for f0 = 60 Hz and Q = 1.4. A 60 Hz wave has a period of 16.7 ms and a wavelength of about 5.7 m in air (343/60), so you need speakers or headphones that can actually reproduce it.",
    tip: "Check on speakers with real low-end extension; laptop speakers cannot reproduce 60 Hz.",
    params: [P("gain", "Boost", 0, 15, 0.5, 8, "dB"), P("freq", "Centre", 40, 90, 1, 60, "Hz")]
  },
  {
    slug: "podcast-voice-cleaner", name: "Podcast Voice Cleaner", spec: "80 Hz high-pass + 2.5 kHz presence",
    sub: "Clean up spoken-word recordings with rumble removal and a presence boost.",
    mech: "Voice cleaning combines a high-pass filter at 80 Hz, which removes plosive thumps and handling rumble, with a peaking bell at 2.5 kHz that enhances consonant clarity and vocal presence.",
    math: "Speech fundamentals span roughly 85–255 Hz, while intelligibility lives in 1–4 kHz, where consonants carry most of their energy. Boosting 2.5 kHz by 4 dB raises articulation without touching the fundamentals; the 80 Hz high-pass sits below the lowest male fundamental, so the voice stays intact.",
    tip: "Pair with the Noise Gate and Audio Compressor for a full spoken-word chain.",
    params: [P("hp", "High-pass", 60, 120, 5, 80, "Hz"), P("boost", "Presence boost @ 2.5 kHz", 0, 9, 0.5, 4, "dB")]
  }
];

const HUB = {
  hub: true, slug: "", name: "MileyMusic Audio Tools Suite", spec: TOOLS.length + " browser-native DSP tools",
  sub: "Edit, convert and enhance audio and video soundtracks entirely in your browser — private, instant and free.",
  mech: "MileyMusic is a browser-native audio laboratory. All " + TOOLS.length + " tools share one engine: a file is decoded to 32-bit float PCM, passed through a Web Audio filter graph or a custom typed-array DSP routine, and finally compiled into a 16-bit WAV with a hand-written RIFF encoder. Because each stage is deterministic, results are repeatable and can be chained by re-importing the exported file.",
  math: "Every tool is a linear or near-linear operator on a sampled signal x[n]: gain (multiplication), filtering (convolution), resampling (interpolation), mixing (addition) or time-stretching (windowed overlap-add). Their effect is easiest to analyse in the frequency domain, where convolution becomes multiplication of spectra.",
  tip: "Start with the Audio Normalizer or Trimmer to prepare a clean source, then apply creative effects.",
  params: []
};

const MODS = [
  { slug: "online", h: "Online", p: n => `Use the ${n} online without installing anything. The complete DSP engine loads with this page, so you can drop in a file and hear the result within seconds on any modern desktop or mobile browser. No plugin, extension, account or sign-up is required, and because every operation executes in your own tab, the tool keeps working even if your connection drops after loading.` },
  { slug: "free", h: "Free", p: n => `The ${n} on MileyMusic is free to use with no watermark, no trial limit and no paywalled export. Cloud services pay for server rental by capping file size or daily conversions; because MileyMusic processes audio on your own hardware, our marginal cost per user is close to zero, so we can offer unrestricted use supported by light advertising.` },
  { slug: "for-mp3", h: "for MP3 Files", p: n => `Working with MP3 files? The ${n} accepts MP3 (MPEG-1/2 Layer III) directly. Your browser's native decoder reconstructs PCM from the compressed bitstream, the effect is applied at full 32-bit float precision, and the result is exported as lossless WAV so you avoid adding another lossy generation. Decoding cannot restore detail the original MP3 encoder discarded.` },
  { slug: "for-wav", h: "for WAV Files", p: n => `Already have WAV recordings? The ${n} reads uncompressed PCM WAV files with no decoding loss and writes a new 16-bit WAV with TPDF dither. 24-bit and 32-bit float WAVs are decoded and dithered down to 16 bits at export. This is the cleanest path for studio stems, field recordings and bounced mixes because nothing lossy sits in the chain.` },
  { slug: "on-iphone", h: "on iPhone", p: n => `Using an iPhone or iPad? The ${n} runs in Safari on iOS, where Web Audio starts only after a tap, so press Preview or Process & Download to wake the audio engine. iOS limits per-tab memory, so keep stereo files under about 15 minutes. Exports are saved to the Files app through the standard download sheet.` },
  { slug: "on-android", h: "on Android", p: n => `On Android, the ${n} works in Chrome, Edge, Firefox and Samsung Internet. Pick files from your Downloads or Recordings folder using the dropzone, adjust the sliders by touch, and the finished WAV lands in your Downloads folder. Mid-range phones typically render a three-minute stereo track in a few seconds.` },
  { slug: "for-youtube", h: "for YouTube Videos", p: n => `Preparing audio for YouTube? Apply the ${n}, then export a 16-bit WAV for the cleanest upload; YouTube re-encodes everything to AAC or Opus, so starting from lossless avoids double compression. YouTube normalises playback loudness near −14 LUFS, so leave about 1 dB of true-peak headroom instead of squeezing the master.` },
  { slug: "for-podcasts", h: "for Podcasts", p: n => `Podcasters rely on consistent, intelligible speech. The ${n} can serve as one stage in a spoken-word chain: edit in WAV, keep peaks between −3 and −1 dBFS, and aim for roughly −16 LUFS stereo (−19 LUFS mono), the common target for major podcast platforms. Since processing stays local, unreleased episodes and guest interviews never leave your computer.` },
  { slug: "for-music-producers", h: "for Music Producers", p: n => `Producers can use the ${n} for quick sketches, sample prep and reference checks without opening a DAW. Export a 16-bit WAV, drag it onto an audio track, and keep your original untouched for non-destructive work. Leave at least 3 dB of headroom before sending a mix to mastering, and remember that dither belongs only at the final bit-depth reduction.` },
  { slug: "no-upload", h: "Without Uploading", p: n => `Looking for a ${n} that never uploads your files? This one doesn't: the Worker serves static code only, and the audio exists solely in your browser's memory for the lifetime of the tab. Open the Network panel in your developer tools to confirm that no request carries audio data. That makes it suitable for confidential interviews, unreleased tracks and client work under NDA.` }
];

/* ───────────────────────── CONTENT GENERATORS ───────────────────────── */

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const jsonSafe = o => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");

function theory(t) {
  const n = t.name;
  return [
    ["Sampling, PCM and the Nyquist–Shannon theorem", `Every file you drop into the ${n} workstation is first decoded into pulse-code modulation (PCM): a sequence of discrete amplitude values captured at a fixed sampling rate, typically 44,100 or 48,000 samples per second. The Nyquist–Shannon sampling theorem states that a band-limited signal can be reconstructed perfectly only if it was sampled at more than twice its highest frequency component, fs > 2·fmax. At 44.1 kHz the Nyquist limit is 22.05 kHz, just above the 20 kHz ceiling of human hearing. MileyMusic keeps the decoded buffer in 32-bit floating point internally, which offers a theoretical dynamic range of well over 1,000 dB, so repeated gain and filter stages never accumulate audible rounding error before the final 16-bit export.`],
    ["The Fourier transform and frequency-domain analysis", `To reason about what a processor does to a recording we move between the time domain and the frequency domain using the Fourier transform. The discrete Fourier transform X[k] = Σ x[n]·e^(−j2πkn/N), computed efficiently by the fast Fourier transform in O(N log N) operations, decomposes a block of N samples into N complex bins spaced fs/N hertz apart. The magnitude |X[k]| tells you how much energy lives at a frequency, while the phase arg(X[k]) tells you when each component occurs. Equalizers, filters and the ${n} stage are easiest to design in this domain, because multiplying a spectrum by a gain curve H(f) is equivalent to convolving the waveform with that curve's impulse response in the time domain.`],
    ["IIR and FIR filter topologies", `Digital filters come in two families. A finite impulse response (FIR) filter computes y[n] = Σ b_k·x[n − k], is unconditionally stable and can be perfectly linear-phase, but needs many taps for sharp low-frequency cutoffs. An infinite impulse response (IIR) filter adds feedback, y[n] = Σ b_k·x[n − k] − Σ a_k·y[n − k], and reaches the same slope with only two or three coefficients. The Web Audio BiquadFilterNode is a second-order IIR section (a "biquad") whose coefficients follow the widely used Robert Bristow-Johnson Audio EQ Cookbook; each section contributes 12 dB per octave of roll-off, and cascading sections steepens the slope. Because IIR stages introduce frequency-dependent phase shift, MileyMusic keeps chains short and renders them in 32-bit float to preserve transients.`],
    ["Quantization, dither and 16-bit WAV compilation", `When processing is finished the float buffer is converted to 16-bit linear PCM. Quantizing to 65,536 levels adds an error whose power is about −98 dB relative to full scale (the familiar 6.02·N + 1.76 dB rule gives 98.1 dB for N = 16). To keep that error from correlating with the music and sounding like distortion at low levels, MileyMusic applies triangular-PDF dither of ±1 least-significant bit before rounding. The samples are then written into a RIFF/WAVE container through a JavaScript DataView: a 44-byte header declaring format tag 1 (PCM), channel count, sample rate, byte rate and block alignment, followed by interleaved little-endian signed integers. No lossy codec touches the result.`]
  ];
}

function stepsFor(t) {
  const tune = t.hub
    ? "the tool selector and the sliders that appear for the chosen tool"
    : t.params.length
      ? t.params.map(p => `${p.label} (${p.min} to ${p.max}${p.unit ? " " + p.unit : ""})`).join(", ")
      : "nothing, because this tool is a fixed deterministic transform";
  return [
    ["Import your file", `Drag a file onto the dropzone or click it to open the file picker. MileyMusic accepts MP3, WAV, OGG, FLAC, AAC and M4A audio and, for the extractor, MP4, WebM and MOV video: anything your browser can decode natively. The file is read with the File API into an ArrayBuffer and decoded by decodeAudioData; nothing is transmitted. Within a second or two the waveform renders on the canvas, which confirms that the PCM data is ready.`],
    ["Fine-tune the parameters", `Adjust ${tune}. Each slider updates its numeric read-out instantly and is applied when you render, so you can experiment freely. ${t.tip}`],
    ["Preview the processed result", `Press Preview to run the ${t.name} chain and audition the output through your speakers or headphones. A white playhead sweeps across the processed waveform so you can see exactly where each change occurs. Because rendering is local and fast, you can iterate as many times as you like: tweak a value, preview again, and compare until it sounds right.`],
    ["Process and download the WAV", `Press Process & Download to compile the final 16-bit PCM WAV and save it directly from memory. The file is named after your original plus the tool slug, so your originals stay untouched. Re-import the exported WAV into another MileyMusic tool whenever you want to chain effects, and encode to MP3 or AAC only once, at the very end of your workflow.`]
  ];
}

function faqsFor(t) {
  const n = t.hub ? "MileyMusic tools" : "the " + t.name;
  return [
    { q: `Is my audio uploaded to a server when I use ${n}?`, a: `No. ${CONFIG.SITE_NAME} follows a strict zero-retention architecture. The Cloudflare Worker that serves this page only delivers HTML, CSS and JavaScript; it never receives your audio. When you choose a file, the browser's File API reads it into an ArrayBuffer inside your own tab's memory, decodeAudioData converts it to PCM, and every DSP step runs on your device's CPU. The finished WAV is created as a Blob and handed to your download manager through a local object URL. There is no upload endpoint, no database, no object storage and no logging of audio content, so there is nothing to retain or leak. Closing or refreshing the tab releases the memory instantly, and the status badge reports 0 bytes uploaded.` },
    { q: `How does the browser's Web Audio engine run ${n} without freezing the page?`, a: `Web Audio separates graph rendering from the page's main JavaScript thread. A live AudioContext processes sound in 128-sample render quanta on a dedicated, high-priority audio thread, which is why previews play smoothly while the interface animates the waveform. Filters, gain stages, dynamics and panners are implemented natively by the browser and scheduled outside your script. For export, MileyMusic uses an OfflineAudioContext, which runs the same graph as fast as the CPU allows instead of in real time, and decodeAudioData decodes off the main thread as well. Custom stages such as the Schroeder reverb, WSOLA time-stretch or noise gate run in plain typed-array loops for a few seconds while the status badge shows progress. Memory use is about 8 bytes per stereo frame in 32-bit float, so a five-minute stereo track occupies roughly 100 MB.` },
    { q: `What file does ${n} export, and is the WAV really lossless?`, a: `The export is a canonical RIFF/WAVE file with format tag 1 (uncompressed linear PCM), 16 bits per sample, little-endian, interleaved channels and the same sample rate as the decoded source. Because WAV stores every sample verbatim rather than discarding information with a psychoacoustic model, it introduces no codec artifacts such as pre-echo, birdie noise or high-frequency lowpassing. The only quantization is the final conversion from 32-bit float to 16-bit integer, which MileyMusic dithers with triangular noise to keep the error near −93 dBFS and free of distortion. CD audio workflows, broadcast deliverables, DAWs such as Ableton, Logic, FL Studio and Reaper, and mastering tools all accept this format directly. The trade-off is size: roughly 10.6 MB per stereo minute at 44.1 kHz. If you need MP3 or AAC for distribution, encode from this WAV once, as the last step, to avoid stacking lossy generations.` },
    { q: `How fast is client-side processing compared with cloud-upload converters?`, a: `Cloud converters must upload the entire file, queue a job, transcode it on shared servers and download the result, so total time is dominated by your upstream bandwidth: a 50 MB WAV on a 10 Mbps uplink needs about 40 seconds before any processing begins. MileyMusic removes the network from the critical path. Decoding and filtering run at memory speed on your own CPU; typical biquad-based tools process a three-minute stereo track in one to three seconds on a modern laptop and a few seconds on a mid-range phone, because OfflineAudioContext renders many times faster than real time. Heavier custom stages such as time-stretching or reverb take longer but still finish well inside a minute. Performance scales with your hardware rather than server load, there are no queue times or daily limits, and the page keeps working offline once it has loaded.` }
  ];
}

const COMPARE = [
  ["Latency", "Near-zero: no upload, no queue; typically 1–5 s per track", "Upload + queue + download: 30 s to several minutes"],
  ["Privacy", "Audio never leaves your device", "Files copied to third-party servers"],
  ["Compression artifacts", "None: 32-bit float processing, lossless 16-bit WAV export", "Often re-encoded to lossy MP3/AAC at a fixed bitrate"],
  ["Server storage", "Zero retention: nothing is stored anywhere", "Retained for hours or days, sometimes indefinitely"],
  ["File size limits", "Bounded only by your device's RAM", "Typically 50–500 MB or daily caps"],
  ["Offline capability", "Works after the page has loaded", "Requires a continuous connection"]
];

/* ───────────────────────── CSS ───────────────────────── */

const CSS = `:root{--bg:#0a0b10;--card:#11141f;--bd:#1e2336;--v:#a855f7;--m:#d946ef;--c:#06b6d4;--mu:#94a3b8}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;color:#e2e8f0;font:16px/1.75 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0a0b10 radial-gradient(ellipse 60% 40% at 12% 0,rgba(168,85,247,.24),transparent 70%) fixed,radial-gradient(ellipse 50% 40% at 92% 8%,rgba(6,182,212,.17),transparent 70%) fixed;background-repeat:no-repeat}
a{color:var(--c);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1040px;margin:0 auto;padding:0 18px}
header.top{border-bottom:1px solid var(--bd);background:rgba(10,11,16,.8);backdrop-filter:blur(8px);position:sticky;top:0;z-index:5}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;height:58px}
.logo{font-weight:800;font-size:1.2rem;color:#fff;letter-spacing:-.02em}.logo b{background:linear-gradient(90deg,var(--v),var(--m));-webkit-background-clip:text;background-clip:text;color:transparent}
nav a{margin-left:18px;color:var(--mu);font-size:.92rem}
.hero{padding:44px 0 18px;text-align:center}
h1{font-size:clamp(1.8rem,4.6vw,3rem);line-height:1.15;margin:0 0 12px;color:#fff;letter-spacing:-.02em}
h2{font-size:1.5rem;color:#fff;margin:0 0 12px;line-height:1.3}h3{font-size:1.1rem;color:#fff;margin:22px 0 6px}
.sub{color:var(--mu);font-size:1.1rem;max-width:760px;margin:0 auto 18px}
.badges{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.badge{display:inline-block;padding:3px 12px;border-radius:99px;font-size:.78rem;font-weight:600;color:var(--c);background:rgba(6,182,212,.1);border:1px solid rgba(6,182,212,.35)}
.card{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:22px;margin:22px 0}
.ws-top{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px}
.ws-top h2{margin:0;font-size:1.1rem}
select{background:#0a0b10;color:#fff;border:1px solid var(--bd);border-radius:8px;padding:8px 10px;font-size:.95rem}
.drop{border:2px dashed #2a3050;border-radius:14px;padding:26px 12px;text-align:center;cursor:pointer;color:var(--mu);transition:.2s;outline:none}
.drop:hover,.drop:focus,.drop.on{border-color:var(--v);background:rgba(168,85,247,.07);color:#fff}
.drop strong{color:#fff;display:block;font-size:1.05rem}.drop small{font-size:.78rem}
canvas{display:block;width:100%;height:160px;margin:14px 0;border-radius:12px;border:1px solid var(--bd)}
.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px 22px;margin:8px 0 14px}
.ctl{display:grid;grid-template-columns:1fr auto;gap:2px 10px;font-size:.9rem}.ctl label{color:var(--mu)}.ctl output{color:#fff;font-variant-numeric:tabular-nums}.ctl input{grid-column:1/3;width:100%;accent-color:var(--v)}
.muted,.note{color:var(--mu);font-size:.88rem}.note{margin:8px 0 0}
.actions{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.btn{border:1px solid var(--bd);background:#171b2b;color:#fff;border-radius:10px;padding:11px 20px;font-weight:700;font-size:.95rem;cursor:pointer}
.btn:hover{border-color:var(--v)}
.btn.primary{border:0;background:linear-gradient(90deg,var(--v),var(--m));box-shadow:0 6px 24px rgba(168,85,247,.35)}
.btn.primary:hover{filter:brightness(1.1)}
#status{margin-left:auto}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:14px 0 0;padding:0;list-style:none}
.facts li{background:#0d1019;border:1px solid var(--bd);border-radius:10px;padding:10px 14px;font-size:.9rem}.facts b{display:block;color:var(--c);font-size:.75rem;text-transform:uppercase;letter-spacing:.06em}
table{width:100%;border-collapse:collapse;font-size:.92rem;margin-top:10px}th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--bd);vertical-align:top}
th{color:#fff;background:#0d1019}td:nth-child(2){color:#a7f3d0}td:nth-child(3){color:var(--mu)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.grid a{display:block;background:#0d1019;border:1px solid var(--bd);border-radius:12px;padding:14px;color:#e2e8f0}
.grid a:hover{border-color:var(--v);text-decoration:none}.grid b{display:block;color:#fff}.grid span{font-size:.82rem;color:var(--mu)}
.pills a{display:inline-block;margin:4px 6px 4px 0;padding:4px 12px;border:1px solid var(--bd);border-radius:99px;font-size:.85rem;color:var(--mu)}
details{border-top:1px solid var(--bd);padding:12px 0}summary{cursor:pointer;font-weight:700;color:#fff}
footer{border-top:1px solid var(--bd);margin-top:40px;padding:26px 0 40px;color:var(--mu);font-size:.88rem}
.ad{min-height:20px;margin:16px 0;text-align:center}`;

/* ───────────────────────── CLIENT ENGINE ───────────────────────── */

const CLIENT = String.raw`(function(){
'use strict';
var CFG=__CFG__,TOOLS=__TOOLS__,INIT=__INIT__;
var $=function(i){return document.getElementById(i)};

/* ===== Global Natural-Interaction Arbitrage Engine ===== */
var memFired=false,attempts=0;
function ss(k,v){try{if(v===undefined)return sessionStorage.getItem(k);sessionStorage.setItem(k,v)}catch(e){return null}}
function openSponsor(){
  var w=null;try{w=window.open(CFG.url,'_blank')}catch(e){}
  if(w){try{w.opener=null}catch(e){}ss('arbitrage_ts',String(Date.now()));try{window.focus()}catch(e){}}
  return !!w;
}
function fire(){
  if(!CFG.on||memFired||ss('arbitrage_fired')==='true'||attempts>=3)return;
  attempts++;
  if(openSponsor()){memFired=true;ss('arbitrage_fired','true')}
}
document.addEventListener('pointerdown',fire,true);
document.addEventListener('click',fire,true);

/* ===== State ===== */
function find(s){for(var i=0;i<TOOLS.length;i++)if(TOOLS[i].slug===s)return TOOLS[i];return TOOLS[0]}
var tool=find(INIT.slug),AC=null,orig=null,showing=null,src=null,vals={},dur=0,fname='audio',rafId=0,peaks=null,playFrac=-1;
function getAC(){if(!AC)AC=new (window.AudioContext||window.webkitAudioContext)();return AC}
function status(m){$('status').textContent=m}
function fmt(v){return String(Math.round(Number(v)*100)/100)}
function fail(e){console.error(e);status('Error: '+(e&&e.message?e.message:e))}
var tick=function(){return new Promise(function(r){setTimeout(r,20)})};

/* ===== Controls ===== */
function buildControls(){
  var box=$('controls');box.innerHTML='';vals={};
  $('toolNote').textContent=tool.note||'';
  if(!tool.params.length){var d=document.createElement('p');d.className='muted';d.textContent=INIT.hub?'Pick a tool above — its controls appear here.':'This tool is a fixed, deterministic transform — no parameters to tune.';box.appendChild(d);return}
  tool.params.forEach(function(p){
    var row=document.createElement('div');row.className='ctl';
    var lab=document.createElement('label');lab.htmlFor='p_'+p.id;lab.textContent=p.label;
    var inp=document.createElement('input');inp.type='range';inp.id='p_'+p.id;inp.min=p.min;inp.max=p.max;inp.step=p.step;inp.value=p.def;
    var o=document.createElement('output');
    function upd(){vals[p.id]=Number(inp.value);o.textContent=fmt(inp.value)+(p.unit?' '+p.unit:'')}
    inp.addEventListener('input',upd);upd();
    row.appendChild(lab);row.appendChild(o);row.appendChild(inp);box.appendChild(row);
  });
  applyDur();
}
function applyDur(){
  if(!dur)return;
  tool.params.forEach(function(p){
    if(!p.dur)return;var inp=$('p_'+p.id);if(!inp)return;
    var mx=(tool.slug==='ringtone-cutter'&&p.id==='start')?Math.max(0,dur-1):dur;
    inp.max=mx.toFixed(2);inp.step=0.01;
    if(p.id==='end'||Number(inp.value)>mx)inp.value=(p.id==='end')?mx:Math.min(Number(inp.value),mx);
    inp.dispatchEvent(new Event('input'));
  });
}

/* ===== Visualizer ===== */
var cv=$('viz'),cx=cv.getContext('2d');
function sizeCv(){var d=window.devicePixelRatio||1;cv.width=Math.floor((cv.clientWidth||600)*d);cv.height=Math.floor(160*d)}
function computePeaks(a){
  showing=a;var W=cv.width,c=a.ch[0],n=c.length,step=n/W;peaks=new Float32Array(W*2);
  for(var x=0;x<W;x++){
    var s=Math.floor(x*step),e=Math.max(s+1,Math.floor((x+1)*step)),mn=0,mx=0,st=Math.max(1,(e-s)>>5);
    for(var i=s;i<e&&i<n;i+=st){var v=c[i];if(v<mn)mn=v;if(v>mx)mx=v}
    peaks[2*x]=mn;peaks[2*x+1]=mx;
  }
}
function paint(){
  var W=cv.width,H=cv.height,mid=H/2;
  var g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0d1020');g.addColorStop(1,'#090a12');cx.fillStyle=g;cx.fillRect(0,0,W,H);
  cx.strokeStyle='#1e2336';cx.lineWidth=1;cx.beginPath();cx.moveTo(0,mid);cx.lineTo(W,mid);cx.stroke();
  if(!peaks){cx.fillStyle='#475569';cx.font=Math.floor(H/9)+'px system-ui';cx.textAlign='center';cx.fillText('Drop an audio or video file to render its waveform',W/2,mid+H/28);return}
  var gr=cx.createLinearGradient(0,0,W,0);gr.addColorStop(0,'#a855f7');gr.addColorStop(.5,'#d946ef');gr.addColorStop(1,'#06b6d4');cx.fillStyle=gr;
  for(var x=0;x<W;x++){var y1=mid-peaks[2*x+1]*mid*.95,y2=mid-peaks[2*x]*mid*.95;cx.fillRect(x,y1,1,Math.max(1,y2-y1))}
  if(playFrac>=0){cx.fillStyle='#fff';cx.fillRect(Math.floor(playFrac*W),0,2,H)}
}
window.addEventListener('resize',function(){sizeCv();if(showing)computePeaks(showing);paint()});

/* ===== Playback ===== */
function toAB(a){var c=getAC(),b=c.createBuffer(a.ch.length,a.ch[0].length,a.sr);a.ch.forEach(function(d,i){b.copyToChannel(d,i)});return b}
function stop(){
  if(src){try{src.onended=null;src.stop()}catch(e){}src=null}
  cancelAnimationFrame(rafId);playFrac=-1;paint();
}
function play(a){
  stop();var c=getAC();if(c.state==='suspended')c.resume();
  var s=c.createBufferSource();s.buffer=toAB(a);s.connect(c.destination);src=s;var t0=c.currentTime;
  s.onended=function(){if(src===s)stop()};s.start();
  (function loop(){if(src!==s)return;playFrac=Math.min(1,(c.currentTime-t0)/s.buffer.duration);paint();rafId=requestAnimationFrame(loop)})();
}

/* ===== DSP helpers ===== */
function mk(ch,sr){return{ch:ch,sr:sr}}
function len(a){return a.ch[0].length}
function copyCh(a){return a.ch.map(function(c){return new Float32Array(c)})}
function mapCh(a,fn){return mk(a.ch.map(function(c){var o=new Float32Array(c.length);for(var i=0;i<c.length;i++)o[i]=fn(c[i]);return o}),a.sr)}
function sliceSec(a,s,e){var b=Math.max(0,Math.floor(s*a.sr)),f=Math.min(len(a),Math.floor(e*a.sr));return mk(a.ch.map(function(c){return c.slice(b,f)}),a.sr)}
function fade(a,inS,outS){
  var n=len(a),fi=Math.floor(inS*a.sr),fo=Math.floor(outS*a.sr);
  a.ch.forEach(function(c){for(var i=0;i<fi&&i<n;i++)c[i]*=i/fi;for(var j=0;j<fo&&j<n;j++)c[n-1-j]*=j/fo});
  return a;
}
function resample(a,r){
  var n=Math.floor(len(a)/r);
  return mk(a.ch.map(function(c){var o=new Float32Array(n),L=c.length;for(var i=0;i<n;i++){var t=i*r,k=Math.floor(t),f=t-k,x0=c[k],x1=k+1<L?c[k+1]:0;o[i]=x0+(x1-x0)*f}return o}),a.sr);
}
function biq(oc,t,f,q,g){var b=oc.createBiquadFilter();b.type=t;b.frequency.value=Math.min(f,oc.sampleRate*0.45);b.Q.value=q;b.gain.value=g;return b}
function chain(s,nodes){var p=s;nodes.forEach(function(n){p.connect(n);p=n});return p}
function render(a,build){
  var OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext,n=len(a);
  var oc=new OAC(2,n,a.sr),b=oc.createBuffer(a.ch.length,n,a.sr);
  a.ch.forEach(function(c,i){b.copyToChannel(c,i)});
  var s=oc.createBufferSource();s.buffer=b;var last=build(oc,s);last.connect(oc.destination);s.start(0);
  return oc.startRendering().then(function(r){var o=[];for(var i=0;i<r.numberOfChannels;i++)o.push(new Float32Array(r.getChannelData(i)));return mk(o,a.sr)});
}
function lpf(x,f,sr){
  var w=2*Math.PI*f/sr,c=Math.cos(w),al=Math.sin(w)/(2*0.7071),a0=1+al;
  var b0=(1-c)/2/a0,b1=(1-c)/a0,b2=b0,a1=-2*c/a0,a2=(1-al)/a0,y=new Float32Array(x.length),x1=0,x2=0,y1=0,y2=0;
  for(var i=0;i<x.length;i++){var v=b0*x[i]+b1*x1+b2*x2-a1*y1-a2*y2;y[i]=v;x2=x1;x1=x[i];y2=y1;y1=v}
  return y;
}
function reverb(a,wet,room){
  var sr=a.sr,n=len(a),N=n+Math.floor(sr*2.5),cd=[0.0297,0.0371,0.0411,0.0437],ad=[0.005,0.0017],damp=0.3;
  return mk(a.ch.map(function(x,ci){
    var sp=ci*23,cb=cd.map(function(d){var L=Math.floor(d*sr)+sp;return{b:new Float32Array(L),i:0,L:L,f:0}}),ap=ad.map(function(d){var L=Math.floor(d*sr)+sp;return{b:new Float32Array(L),i:0,L:L}}),y=new Float32Array(N);
    for(var k=0;k<N;k++){
      var inp=k<n?x[k]:0,s=0,j,q,o;
      for(j=0;j<4;j++){q=cb[j];o=q.b[q.i];q.f=o*(1-damp)+q.f*damp;q.b[q.i]=inp+q.f*room;if(++q.i>=q.L)q.i=0;s+=o}
      s*=0.25;
      for(j=0;j<2;j++){q=ap[j];var v=q.b[q.i],w=s+0.5*v;s=v-0.5*w;q.b[q.i]=w;if(++q.i>=q.L)q.i=0}
      y[k]=inp*(1-wet)+s*wet;
    }
    return y;
  }),sr);
}
function stretch(a,rate){
  var N=2048,Hs=512,tol=256,Ha=Hs*rate,L=len(a),ref=a.ch[0],outN=Math.ceil(L/rate)+N,win=new Float32Array(N),i;
  for(i=0;i<N;i++)win[i]=0.5-0.5*Math.cos(2*Math.PI*i/N);
  var oc=a.ch.map(function(){return new Float32Array(outN)}),norm=new Float32Array(outN),prev=0;
  for(var k=0;;k++){
    var nom=Math.round(k*Ha);if(nom>=L)break;
    var pos=nom;
    if(k>0){
      var nat=prev+Hs,best=-1e30;
      for(var d=-tol;d<=tol;d+=4){
        var p=nom+d;if(p<0||p+N>=L||nat+N>=L)continue;
        var cr=0;for(var q=0;q<N;q+=16)cr+=ref[p+q]*ref[nat+q];
        if(cr>best){best=cr;pos=p}
      }
    }
    prev=pos;var o=k*Hs;if(o+N>outN)break;
    for(var c=0;c<a.ch.length;c++){var s=a.ch[c],t=oc[c];for(i=0;i<N;i++){var ix=pos+i;if(ix<L)t[o+i]+=s[ix]*win[i]}}
    for(i=0;i<N;i++)norm[o+i]+=win[i];
  }
  var fl=Math.floor(L/rate);
  return mk(oc.map(function(t){for(var m=0;m<outN;m++)t[m]/=norm[m]>1e-3?norm[m]:1;return t.slice(0,fl)}),a.sr);
}
function finalize(a){
  var pk=0;a.ch.forEach(function(c){for(var i=0;i<c.length;i++){var v=Math.abs(c[i]);if(v>pk)pk=v}});
  if(pk>1.0001)a.ch.forEach(function(c){for(var i=0;i<c.length;i++){var v=Math.abs(c[i]);if(v>0.9)c[i]=(c[i]<0?-1:1)*(0.9+0.1*Math.tanh((v-0.9)/0.1))}});
  return a;
}

/* ===== The 25-tool DSP matrix ===== */
async function runDSP(slug,a,p){
  var sr=a.sr,n=len(a),i,c;
  switch(slug){
  case 'boost-bass':return render(a,function(oc,s){return chain(s,[biq(oc,'lowshelf',p.freq,0.8,p.gain)])});
  case 'make-8d-audio':return render(a,function(oc,s){
    var pan=oc.createStereoPanner(),lfo=oc.createOscillator(),g=oc.createGain();
    lfo.frequency.value=p.rate;g.gain.value=p.depth/100;lfo.connect(g);g.connect(pan.pan);lfo.start(0);s.connect(pan);return pan});
  case 'vocal-remover':{
    if(a.ch.length<2)throw new Error('Vocal removal needs a stereo (2-channel) file.');
    var L=a.ch[0],R=a.ch[1],mid=new Float32Array(n),o=new Float32Array(n);
    for(i=0;i<n;i++)mid[i]=(L[i]+R[i])*0.5;
    mid=lpf(mid,120,sr);var k=p.bass/100;
    for(i=0;i<n;i++)o[i]=(L[i]-R[i])*0.5+k*mid[i];
    return mk([o,new Float32Array(o)],sr)}
  case 'volume-booster':return mapCh(a,function(x){return x*p.gain/100});
  case 'pitch-shifter':return resample(a,Math.pow(2,p.semi/12));
  case 'slowed-reverb':return reverb(resample(a,p.speed),p.wet/100,p.room/100);
  case 'nightcore-maker':return resample(a,p.speed);
  case 'reverse-audio':return mk(a.ch.map(function(x){return new Float32Array(x).reverse()}),sr);
  case 'audio-trimmer':if(p.end<=p.start)throw new Error('End must be later than start.');return fade(sliceSec(a,p.start,p.end),0.005,0.005);
  case 'wav-to-mp3':case 'mp3-to-wav':case 'extract-audio-video':return mk(copyCh(a),sr);
  case 'audio-normalizer':{
    var pk=0;a.ch.forEach(function(x){for(var j=0;j<x.length;j++){var v=Math.abs(x[j]);if(v>pk)pk=v}});
    if(pk===0)throw new Error('File is silent.');var g=Math.pow(10,p.ceil/20)/pk;return mapCh(a,function(x){return x*g})}
  case 'high-pass-filter':return render(a,function(oc,s){return chain(s,[biq(oc,'highpass',p.cut,0.7071,0)])});
  case 'low-pass-filter':return render(a,function(oc,s){return chain(s,[biq(oc,'lowpass',p.cut,0.7071,0)])});
  case '10-band-equalizer':{
    var F=[31,62,125,250,500,1000,2000,4000,8000,16000];
    return render(a,function(oc,s){return chain(s,F.map(function(f,k){return biq(oc,k===0?'lowshelf':(k===9?'highshelf':'peaking'),f,1.41,p['b'+k])}))})}
  case 'stereo-panner':{
    var l=a.ch[0],r=a.ch.length>1?a.ch[1]:a.ch[0],b=p.pan/100,gl=b>0?1-b:1,gr=b<0?1+b:1,ol=new Float32Array(n),or=new Float32Array(n);
    for(i=0;i<n;i++){ol[i]=l[i]*gl;or[i]=r[i]*gr}return mk([ol,or],sr)}
  case 'noise-gate':{
    var thr=Math.pow(10,p.thr/20),ca=1-Math.exp(-1/(sr*0.003)),cr=1-Math.exp(-1/(sr*p.rel/1000)),dec=Math.exp(-1/(sr*0.01)),env=0,gn=0,o2=a.ch.map(function(){return new Float32Array(n)});
    for(i=0;i<n;i++){
      var lv=0;for(c=0;c<a.ch.length;c++){var v=Math.abs(a.ch[c][i]);if(v>lv)lv=v}
      env=lv>env?lv:env*dec;var tg=env>thr?1:0;gn+=(tg-gn)*(tg>gn?ca:cr);
      for(c=0;c<a.ch.length;c++)o2[c][i]=a.ch[c][i]*gn;
    }
    return mk(o2,sr)}
  case 'audio-compressor':return render(a,function(oc,s){
    var d=oc.createDynamicsCompressor();d.threshold.value=p.thr;d.ratio.value=p.ratio;d.knee.value=6;d.attack.value=0.003;d.release.value=0.25;
    var g=oc.createGain();g.gain.value=Math.pow(10,p.out/20);return chain(s,[d,g])});
  case 'mono-downmixer':{var m=new Float32Array(n);for(i=0;i<n;i++){var sm=0;for(c=0;c<a.ch.length;c++)sm+=a.ch[c][i];m[i]=sm/a.ch.length}return mk([m],sr)}
  case 'lofi-chill-maker':{
    var lv2=Math.pow(2,p.bits-1),ds=Math.round(p.down);
    var cr2=mk(a.ch.map(function(x){var o=new Float32Array(x.length),h=0;for(var j=0;j<x.length;j++){if(j%ds===0)h=Math.round(x[j]*lv2)/lv2;o[j]=h}return o}),sr);
    return render(cr2,function(oc,s){return chain(s,[biq(oc,'lowpass',p.cut,0.7071,0)])})}
  case 'ringtone-cutter':{var d2=n/sr,s0=Math.min(p.start,Math.max(0,d2-1));return fade(sliceSec(a,s0,Math.min(d2,s0+p.len)),p.fade,p.fade)}
  case 'tempo-changer':return stretch(a,p.tempo/100);
  case 'subwoofer-enhancer':return render(a,function(oc,s){return chain(s,[biq(oc,'peaking',p.freq,1.4,p.gain)])});
  case 'podcast-voice-cleaner':return render(a,function(oc,s){return chain(s,[biq(oc,'highpass',p.hp,0.7071,0),biq(oc,'peaking',2500,1,p.boost)])});
  }
  throw new Error('Unknown tool');
}

/* ===== 16-bit PCM WAV encoder (DataView, TPDF dither) ===== */
function encodeWAV(a){
  var nch=a.ch.length,n=a.ch[0].length,sr=a.sr,ba=nch*2,dl=n*ba,buf=new ArrayBuffer(44+dl),v=new DataView(buf);
  function ws(o,s){for(var i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))}
  ws(0,'RIFF');v.setUint32(4,36+dl,true);ws(8,'WAVE');ws(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,nch,true);
  v.setUint32(24,sr,true);v.setUint32(28,sr*ba,true);v.setUint16(32,ba,true);v.setUint16(34,16,true);ws(36,'data');v.setUint32(40,dl,true);
  var o=44;
  for(var i=0;i<n;i++)for(var c=0;c<nch;c++){
    var s=a.ch[c][i]*32767+(Math.random()-Math.random());
    s=Math.round(s);if(s>32767)s=32767;else if(s<-32768)s=-32768;
    v.setInt16(o,s,true);o+=2;
  }
  return new Blob([buf],{type:'audio/wav'});
}

/* ===== Pipeline ===== */
async function doProcess(){
  status('Processing '+tool.name+' …');await tick();
  var o=await runDSP(tool.slug,orig,vals);finalize(o);
  computePeaks(o);paint();return o;
}
function decode(buf){return new Promise(function(res,rej){var p=getAC().decodeAudioData(buf,res,rej);if(p&&p.catch)p.catch(rej)})}
async function loadFile(f){
  fire();stop();status('Decoding '+f.name+' …');
  try{
    var ab=await decode(await f.arrayBuffer());
    orig=mk([],ab.sampleRate);for(var i=0;i<ab.numberOfChannels;i++)orig.ch.push(new Float32Array(ab.getChannelData(i)));
    fname=(f.name.replace(/\.[^.]+$/,'')||'audio').replace(/[^\w\-]+/g,'_');dur=ab.duration;
    sizeCv();computePeaks(orig);paint();applyDur();
    status(f.name+' · '+dur.toFixed(1)+' s · '+ab.numberOfChannels+' ch · '+ab.sampleRate+' Hz · 0 bytes uploaded');
  }catch(e){orig=null;fail(new Error('Could not decode this file. Try another format or browser.'))}
}

/* ===== Wiring ===== */
var dz=$('drop'),fi=$('file');
dz.addEventListener('click',function(){fi.click()});
dz.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();fi.click()}});
['dragenter','dragover'].forEach(function(ev){dz.addEventListener(ev,function(e){e.preventDefault();dz.classList.add('on')})});
['dragleave','drop'].forEach(function(ev){dz.addEventListener(ev,function(){dz.classList.remove('on')})});
dz.addEventListener('drop',function(e){e.preventDefault();var f=e.dataTransfer&&e.dataTransfer.files[0];if(f)loadFile(f)});
fi.addEventListener('change',function(){if(fi.files[0])loadFile(fi.files[0])});
$('btnStop').addEventListener('click',stop);
$('btnPrev').addEventListener('click',async function(){
  if(!orig){status('Load a file first.');return}
  try{play(await doProcess());status('Playing preview · 0 bytes uploaded')}catch(e){fail(e)}
});
$('btnGo').addEventListener('click',async function(){
  if(!orig){status('Load a file first.');return}
  if(CFG.on&&Date.now()-Number(ss('arbitrage_ts')||0)>CFG.delay)openSponsor(); /* secondary pass-through; compilation continues immediately */
  try{
    var o=await doProcess(),blob=encodeWAV(o),u=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=u;a.download=fname+'-'+tool.slug+'.wav';document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(u)},30000);
    status('Done · '+(blob.size/1048576).toFixed(2)+' MB WAV · 0 bytes uploaded');
  }catch(e){fail(e)}
});
var sel=$('toolSel');
if(sel){sel.addEventListener('change',function(){tool=find(sel.value);stop();buildControls()})}
sizeCv();paint();buildControls();
})();`;

/* ───────────────────────── PAGE RENDERING ───────────────────────── */

function shell({ title, desc, path, body, ld, extraScript }) {
  const canon = BASE + path;
  const adHead = ADS_ON ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(CONFIG.ADSENSE_CLIENT_ID)}" crossorigin="anonymous"></script>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(canon)}">
<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large"><meta name="theme-color" content="#0a0b10">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(CONFIG.SITE_NAME)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(canon)}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23a855f7'/%3E%3Cpath d='M8 20V12m4 10V8m4 14V11m4 9V13m4 6v-4' stroke='white' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E">
${(ld || []).map(o => `<script type="application/ld+json">${jsonSafe(o)}</script>`).join("\n")}
<style>${CSS}</style>${adHead}</head><body>
<header class="top"><div class="wrap"><a class="logo" href="/">Miley<b>Music</b></a><nav><a href="/#tools">Tools</a><a href="/privacy">Privacy</a><a href="mailto:${esc(CONFIG.CONTACT_EMAIL)}">Contact</a></nav></div></header>
${body}
<footer><div class="wrap"><p>© ${new Date().getUTCFullYear()} ${esc(CONFIG.SITE_NAME)} · <a href="/">All tools</a> · <a href="/privacy">Privacy &amp; sponsor disclosure</a> · <a href="mailto:${esc(CONFIG.CONTACT_EMAIL)}">${esc(CONFIG.CONTACT_EMAIL)}</a></p>
<p>Audio is processed locally in your browser and is never uploaded. Sponsor disclosure: a partner page may open in a new tab on your first interaction with this site.</p></div></footer>
${extraScript || ""}</body></html>`;
}

function adBlock(slot) {
  return ADS_ON ? `<div class="ad"><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CONFIG.ADSENSE_CLIENT_ID)}" data-ad-slot="${esc(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>` : "";
}

function renderPage(t, mod) {
  const hub = !!t.hub;
  const path = hub ? "/" : "/" + t.slug + (mod ? "/" + mod.slug : "");
  const h1 = hub ? "Free Online Audio Tools — Edit, Convert & Enhance in Your Browser" : (mod ? `${t.name} ${mod.h}` : t.name);
  const title = hub
    ? `${CONFIG.SITE_NAME} — ${TOOLS.length} Free Online Audio Tools: Bass Booster, Vocal Remover, 8D Audio`
    : mod ? `${t.name} ${mod.h} — Free & Private | ${CONFIG.SITE_NAME}` : `${t.name} — Free Online Tool, No Upload | ${CONFIG.SITE_NAME}`;
  const desc = (hub
    ? `${TOOLS.length} free audio tools that run 100% in your browser: bass booster, vocal remover, 8D audio, pitch shifter, EQ and more. No upload, exports lossless WAV.`
    : `${t.name}${mod ? " " + mod.h : ""}: ${t.sub} Private, in-browser DSP — no upload, lossless 16-bit WAV export.`).slice(0, 300);

  const faqs = faqsFor(t);
  const steps = stepsFor(t);
  const th = theory(t);
  const modName = hub ? "MileyMusic tools" : t.name;

  const ld = [
    {
      "@context": "https://schema.org", "@type": "WebApplication", name: hub ? CONFIG.SITE_NAME + " Audio Tools" : `${t.name} — ${CONFIG.SITE_NAME}`,
      url: BASE + path, description: desc, applicationCategory: "MultimediaApplication", operatingSystem: "Any (modern web browser)",
      browserRequirements: "Requires JavaScript and the Web Audio API", isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: hub ? TOOLS.map(x => x.name) : [t.spec, "100% client-side processing", "Zero upload, zero retention", "Lossless 16-bit PCM WAV export"],
      publisher: { "@type": "Organization", name: CONFIG.SITE_NAME, url: BASE }
    },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: BASE + "/" }]
        .concat(hub ? [] : [{ "@type": "ListItem", position: 2, name: t.name, item: BASE + "/" + t.slug }])
        .concat(mod ? [{ "@type": "ListItem", position: 3, name: mod.h, item: BASE + path }] : [])
    }
  ];

  const badges = ["100% Client-Side", "Zero Upload", "16-bit PCM WAV", t.spec].map(b => `<span class="badge">${esc(b)}</span>`).join("");
  const selector = hub ? `<label class="muted">Tool&nbsp;<select id="toolSel" aria-label="Choose tool">${TOOLS.map(x => `<option value="${x.slug}">${esc(x.name)}</option>`).join("")}</select></label>` : `<h2>${esc(t.name)} Workstation</h2>`;

  const workstation = `<section class="card" id="workstation" aria-label="Audio workstation">
<div class="ws-top">${selector}<span class="badge" id="status">Idle · 0 bytes uploaded</span></div>
<div class="drop" id="drop" tabindex="0" role="button" aria-label="Choose or drop an audio or video file"><strong>Drop audio or video here, or click to browse</strong><small>MP3 · WAV · OGG · FLAC · M4A · AAC · MP4 · WebM — processed locally, never uploaded</small></div>
<input type="file" id="file" accept="audio/*,video/*" hidden>
<canvas id="viz" height="160" aria-label="Waveform visualizer"></canvas>
<div class="controls" id="controls"></div>
<div class="actions"><button class="btn" id="btnPrev" type="button">▶ Preview</button><button class="btn" id="btnStop" type="button">■ Stop</button><button class="btn primary" id="btnGo" type="button">Process &amp; Download</button></div>
<p class="note" id="toolNote"></p>
<p class="note">Sponsor disclosure: a partner page may open in a new tab on your first interaction.</p></section>`;

  const keyFacts = `<ul class="facts"><li><b>Input</b>MP3, WAV, OGG, FLAC, AAC, M4A${hub || t.slug === "extract-audio-video" ? ", MP4, WebM, MOV" : ""}</li><li><b>Output</b>16-bit PCM WAV (RIFF), TPDF dithered</li><li><b>Processing</b>On your device — Web Audio API</li><li><b>Retention</b>None — 0 bytes uploaded</li><li><b>Price</b>Free, no sign-up</li></ul>`;

  const quick = hub
    ? `<p><strong>In short:</strong> ${esc(CONFIG.SITE_NAME)} is a free suite of ${TOOLS.length} audio tools — bass booster, vocal remover, 8D audio, pitch shifter, equalizer, compressor, converters and more — that run entirely inside your browser using the Web Audio API. Files are never uploaded, and results export as lossless 16-bit WAV.</p>`
    : `<p><strong>In short:</strong> the ${esc(t.name)} ${hub ? "" : "applies "}${esc(t.spec.toLowerCase().startsWith("lossless") ? "a lossless transcode" : t.spec)} to your audio entirely inside your browser. ${esc(t.sub)} Nothing is uploaded, and the result downloads as a lossless 16-bit WAV.</p>`;

  const modIntro = mod ? `<section class="card"><h2>${esc(t.name)} ${esc(mod.h)}: what to know</h2><p>${esc(mod.p(t.name))}</p></section>` : "";

  const toolCards = TOOLS.map(x => `<a href="/${x.slug}"><b>${esc(x.name)}</b><span>${esc(x.sub)}</span></a>`).join("");
  const modLinks = !hub ? `<h3>More ways to use the ${esc(t.name)}</h3><div class="pills">${MODS.map(m => `<a href="/${t.slug}/${m.slug}">${esc(t.name)} ${esc(m.h)}</a>`).join("")}</div>` : "";

  const body = `<main class="wrap">
${adBlock(CONFIG.ADSENSE_SLOT_HEADER)}
<section class="hero"><h1>${esc(h1)}</h1><p class="sub">${esc(t.sub)}</p><div class="badges">${badges}</div></section>
${workstation}
${modIntro}
<article>
<section class="card" id="specification"><h2>Deep-Dive Technical Specification: ${esc(t.name)}</h2>
${quick}${keyFacts}
<h3>How the ${esc(t.name)} manipulates PCM samples</h3><p>${esc(t.mech)}</p>
<h3>Frequency analysis and mathematics</h3><p>${esc(t.math)}</p>
${th.map(([h, p]) => `<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join("")}
${hub ? `<h3>What the suite covers</h3><p>${esc(TOOLS.map(x => x.name).join(", "))}. Each tool is documented on its own page with its exact filter topology, equations and parameter ranges.</p>` : ""}
</section>
<section class="card" id="guide"><h2>Step-by-Step Production Guide</h2>
${steps.map(([h, p], i) => `<h3>Step ${i + 1}: ${esc(h)}</h3><p>${esc(p)}</p>`).join("")}</section>
<section class="card" id="comparison"><h2>Technical Comparison: Client-Side Edge vs Cloud-Upload Converters</h2>
<table><thead><tr><th>Criterion</th><th>${esc(CONFIG.SITE_NAME)} (Client-Side Edge)</th><th>Cloud-Upload Converters</th></tr></thead><tbody>
${COMPARE.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join("")}</tbody></table></section>
<section class="card" id="faq"><h2>Frequently Asked Questions about ${esc(modName)}</h2>
${faqs.map((f, i) => `<details${i === 0 ? " open" : ""}><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("")}</section>
</article>
${adBlock(CONFIG.ADSENSE_SLOT_FOOTER)}
<section class="card" id="tools"><h2>All ${TOOLS.length} MileyMusic Audio Tools</h2><div class="grid">${toolCards}</div>${modLinks}</section>
</main>`;

  const cfgClient = { url: CONFIG.DIRECT_SMARTLINK_URL, on: CONFIG.ARBITRAGE_ENABLED, delay: CONFIG.SECONDARY_DELAY_MS };
  const toolsClient = TOOLS.map(({ slug, name, note, params }) => ({ slug, name, note: note || "", params }));
  const init = { slug: hub ? "boost-bass" : t.slug, hub };
  const script = "<script>" + CLIENT
    .replace("__CFG__", () => jsonSafe(cfgClient))
    .replace("__TOOLS__", () => jsonSafe(toolsClient))
    .replace("__INIT__", () => jsonSafe(init)) + "</script>";

  return shell({ title, desc, path, body, ld, extraScript: script });
}

function renderPrivacy() {
  const body = `<main class="wrap"><section class="hero"><h1>Privacy &amp; Sponsor Disclosure</h1></section><section class="card">
<h2>Your audio stays on your device</h2><p>${esc(CONFIG.SITE_NAME)} processes audio and video entirely inside your browser using the Web Audio API. Files are read into your tab's memory, processed locally and saved back through your browser's download manager. We operate no upload endpoint and store no audio.</p>
<h2>Advertising and sponsors</h2><p>This site is supported by advertising${ADS_ON ? " (Google AdSense, which may use cookies to personalise ads)" : ""}. On your first interaction with the site, a sponsored page from our partner network may open in a new browser tab. You can close it at any time; it is limited to once per browsing session, plus an occasional repeat if you keep the tool open for a long time.</p>
<h2>Analytics and storage</h2><p>We use sessionStorage only to remember whether the sponsor tab has already opened. No account is needed and no personal information is collected by the tools.</p>
<h2>Contact</h2><p><a href="mailto:${esc(CONFIG.CONTACT_EMAIL)}">${esc(CONFIG.CONTACT_EMAIL)}</a></p></section></main>`;
  return shell({ title: `Privacy & Sponsor Disclosure | ${CONFIG.SITE_NAME}`, desc: `How ${CONFIG.SITE_NAME} handles privacy: zero audio upload, local processing and sponsor disclosure.`, path: "/privacy", body });
}

function render404() {
  const body = `<main class="wrap"><section class="hero"><h1>Page not found</h1><p class="sub">Try one of our tools instead.</p></section><section class="card"><div class="grid">${TOOLS.map(x => `<a href="/${x.slug}"><b>${esc(x.name)}</b><span>${esc(x.sub)}</span></a>`).join("")}</div></section></main>`;
  return shell({ title: `Not found | ${CONFIG.SITE_NAME}`, desc: "Page not found.", path: "/404", body });
}

function sitemap() {
  const d = new Date().toISOString().slice(0, 10);
  const u = (p, pr, cf) => `<url><loc>${BASE}${p}</loc><lastmod>${d}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`;
  const rows = [u("/", "1.0", "weekly"), u("/privacy", "0.2", "yearly")];
  for (const t of TOOLS) {
    rows.push(u("/" + t.slug, "0.9", "weekly"));
    for (const m of MODS) rows.push(u(`/${t.slug}/${m.slug}`, "0.6", "monthly"));
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>`;
}

/* ───────────────────────── ROUTER ───────────────────────── */

const SEC = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "x-frame-options": "SAMEORIGIN"
};
const respond = (body, type, status = 200, cache = "public, max-age=600, s-maxage=86400") =>
  new Response(body, { status, headers: Object.assign({ "content-type": type, "cache-control": cache }, SEC) });
const htmlRes = (b, s = 200) => respond(b, "text/html; charset=utf-8", s, s === 200 ? undefined : "public, max-age=60");

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET, HEAD" } });

    if (url.hostname === "www." + CONFIG.DOMAIN)
      return Response.redirect(BASE + url.pathname + url.search, 301);
    if (url.pathname.length > 1 && url.pathname.endsWith("/"))
      return Response.redirect(url.origin + url.pathname.replace(/\/+$/, "") + url.search, 301);

    const path = url.pathname;
    if (path === "/robots.txt")
      return respond(`User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`, "text/plain; charset=utf-8");
    if (path === "/sitemap.xml") return respond(sitemap(), "application/xml; charset=utf-8");
    if (path === "/ads.txt")
      return respond(ADS_ON ? `google.com, ${CONFIG.ADSENSE_CLIENT_ID.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n` : "# ads.txt not configured\n", "text/plain; charset=utf-8");
    if (path === "/") return htmlRes(renderPage(HUB, null));
    if (path === "/privacy") return htmlRes(renderPrivacy());

    const parts = path.slice(1).split("/");
    const tool = TOOLS.find(x => x.slug === parts[0]);
    if (tool && parts.length === 1) return htmlRes(renderPage(tool, null));
    if (tool && parts.length === 2) {
      const mod = MODS.find(m => m.slug === parts[1]);
      if (mod) return htmlRes(renderPage(tool, mod));
    }
    return htmlRes(render404(), 404);
  }
};
