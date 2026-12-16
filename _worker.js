const CONFIG = {
  DOMAIN: "mileymusic.space",
  SITE_NAME: "MileyMusic",
  DIRECT_SMARTLINK_URL: "https://uplcm.com/4/12508332",
  ADSENSE_CLIENT_ID: "ca-pub-XXXXXXXXXXXXXXXX",
  ADSENSE_SLOT_HEADER: "1234567890",
  ADSENSE_SLOT_FOOTER: "0987654321",
  CONTACT_EMAIL: "support@mileymusic.space"
};

const BASE = "https://" + CONFIG.DOMAIN;
const ADS_ENABLED = !/X{8}/.test(CONFIG.ADSENSE_CLIENT_ID);
const RANGE = (id, label, min, max, step, value, unit, extra) => Object.assign({ id, label, min, max, step, value, unit: unit || "", type: "range" }, extra || {});
const SELECT = (id, label, options, value) => ({ id, label, options, value, type: "select" });

const TOOLS = [
  {
    slug: "image-enhancer", name: "Image Enhancer", category: "image", input: "image/*",
    sub: "Improve contrast and fine edge detail on a photo with a local Canvas workflow.", spec: "Canvas contrast adjustment + unsharp mask",
    mech: "The enhancer decodes an image into an RGBA Canvas pixel matrix, adjusts contrast around the 8-bit midpoint, then applies an unsharp mask. The mask estimates local blur from a compact neighborhood and adds a scaled difference between the source pixel and that local average. Alpha is preserved, processing is performed on a copy, and the source file remains unchanged. A Canvas export is generated in the browser as a PNG so there is no server round-trip or extra upload-compression stage.",
    math: "For a normalized contrast factor c, each color component is mapped as y = clamp(128 + c(x − 128), 0, 255). The unsharp-mask equation is y = x + k(x − B(x)), where B is a local box-blur estimate and k is the sharpness amount. This is a spatial high-boost filter: flat regions where x ≈ B(x) stay nearly constant, while edges with a large local difference gain acutance. Clamping prevents invalid channel values; the alpha channel is not filtered.",
    tip: "Use modest sharpness on portraits. Strong edge boosts can create halos around high-contrast boundaries.",
    params: [RANGE("contrast", "Contrast", 50, 180, 1, 110, "%"), RANGE("sharpness", "Unsharp mask", 0, 2, 0.1, 0.8, "×")]
  },
  {
    slug: "remove-background-image", name: "Remove Background from Image", category: "image", input: "image/*",
    sub: "Create a transparent PNG by sampling the border color and removing connected background pixels.", spec: "Corner-sampled chroma distance + edge-connected threshold",
    mech: "Background removal samples small patches at the four image corners to estimate a likely background color. It compares each border-connected pixel against that estimate in RGB space, then uses a flood-fill queue to remove only similar pixels connected to the outer edge. That connectivity condition protects many foreground regions that happen to share a background-like color. The remaining pixels keep their original RGB values and receive transparent alpha in Canvas ImageData; no segmentation server or model upload is involved.",
    math: "For source color (R,G,B) and estimated background (Rb,Gb,Bb), the simple chroma distance is d = √((R−Rb)² + (G−Gb)² + (B−Bb)²). A pixel is eligible when d ≤ τ, where τ is the threshold slider. A four-neighbor flood fill starts at the perimeter and visits eligible pixels; visited alpha is set to zero. This is a fast color-key approximation, not semantic AI segmentation, so shadows, gradients and backgrounds that touch the subject need careful threshold tuning.",
    tip: "A plain, evenly lit background gives the cleanest result. Lower the tolerance when hair or clothing starts disappearing.",
    params: [RANGE("tolerance", "Background color tolerance", 8, 150, 1, 52, "levels")]
  },
  {
    slug: "audio-transcriber", name: "Audio Transcriber", category: "speech", input: "audio/*",
    sub: "Transcribe speech with the browser's native Web Speech Recognition engine and download the text locally.", spec: "SpeechRecognition API · live microphone transcription",
    mech: "This tool wraps the browser's SpeechRecognition or webkitSpeechRecognition implementation. It requests microphone access only after you press Start, configures a recognition language, and listens for interim and finalized hypotheses. Final phrases are appended to an editable transcript field; pressing Process & Download saves that text as UTF-8. The website does not receive microphone data, although a browser vendor may process recognition audio according to its own implementation and privacy settings. The Web Speech API does not expose a standard method for feeding an arbitrary audio file into recognition, so this is a live-microphone workflow.",
    math: "Speech recognition estimates a word sequence W from acoustic observations X by maximizing P(W|X) ∝ P(X|W)P(W). Modern engines combine acoustic feature extraction, language models and decoding; the web page receives timed text hypotheses rather than raw PCM or model weights. Recognition quality depends on microphone signal-to-noise ratio, language selection, speaker overlap and endpointing. The browser API is event-driven: interim results may be revised, while final results are committed to the transcript.",
    tip: "Use a quiet room, choose the closest language variant, and review names and numbers before sharing the transcript.",
    params: [SELECT("language", "Recognition language", ["en-US", "en-GB", "hi-IN", "es-ES", "fr-FR", "de-DE", "ja-JP"], "en-US")]
  },
  {
    slug: "text-to-speech-generator", name: "Text to Speech Generator", category: "tts", input: "text/plain,.txt",
    sub: "Read text aloud with browser speech synthesis and tune speaking rate and pitch.", spec: "SpeechSynthesis API · adjustable pitch and rate",
    mech: "The generator constructs a SpeechSynthesisUtterance from the text you enter, assigns the selected browser voice when available, and sets its rate and pitch before queuing it with speechSynthesis.speak(). The voices are supplied by the operating system or browser and may be downloaded or cloud-backed depending on the device. Browser speech synthesis exposes playback controls but no standard PCM stream or downloadable encoded-audio buffer. For that reason, the action speaks the text and downloads a plain-text copy of the script instead of pretending to create a WAV recording.",
    math: "The Web Speech API expresses rate and pitch as relative controls rather than a universal physical unit. A rate near 1 is the voice's default; values below 1 lengthen phoneme timing and values above 1 shorten it. Pitch is a relative multiplier around the selected voice's baseline. Exact formant behavior, latency and voice quality are engine-specific, so the same settings may sound different on two operating systems. The script export preserves the Unicode source text, not the rendered waveform.",
    tip: "Preview short passages first. Voice availability and pronunciation vary by browser, locale and installed speech packs.",
    params: [RANGE("rate", "Speaking rate", 0.5, 2, 0.05, 1, "×"), RANGE("pitch", "Pitch", 0.5, 2, 0.05, 1, "×")]
  },
  {
    slug: "boost-bass", name: "Bass Booster", category: "audio", input: "audio/*",
    sub: "Add low-frequency weight with a parametric low-shelf biquad centered near 200 Hz.", spec: "Low-shelf BiquadFilter at 200 Hz",
    mech: "The bass booster decodes audio to floating-point PCM and renders it through a second-order low-shelf BiquadFilterNode. Frequencies below the corner receive the chosen gain, while the transition above the corner is controlled by the shelf shape. OfflineAudioContext renders the graph locally at the source sample rate, then the resulting PCM is compiled to WAV. Since gain raises noise and peaks along with bass, a large boost can clip and may need a lower output level.",
    math: "A gain of G dB corresponds to amplitude ratio A = 10^(G/20). A low shelf is a biquadratic transfer function H(z) = (b0 + b1z⁻¹ + b2z⁻²)/(1 + a1z⁻¹ + a2z⁻²), with coefficients determined by corner frequency, sample rate, gain and Q. The Nyquist limit is fs/2, so a valid corner must remain below that limit; the implementation clamps its cutoff to a safe fraction of the sample rate.",
    tip: "Begin with a 3–6 dB boost. Check for clipping and compare on speakers that can reproduce the low end.",
    params: [RANGE("gain", "Bass gain", 0, 24, 0.5, 9, "dB"), RANGE("freq", "Corner frequency", 60, 300, 5, 200, "Hz")]
  },
  {
    slug: "make-8d-audio", name: "8D Audio Maker", category: "audio", input: "audio/*",
    sub: "Move a stereo image left and right with an automatically oscillating panner.", spec: "StereoPannerNode + 0.2 Hz low-frequency oscillator",
    mech: "An oscillator drives the pan AudioParam of a StereoPannerNode in an OfflineAudioContext. At the default 0.2 Hz, the pan completes one left-right-left cycle every five seconds. The panner uses equal-power behavior so the image moves while average perceived level remains reasonably stable. The effect is rendered from the local buffer and exported to WAV; headphones reveal the movement most clearly, while speakers can blur the stereo cue through room reflections and crosstalk.",
    math: "Pan is p(t) = D sin(2πfLt), where D is depth from zero to one and fL is the LFO frequency. Equal-power gains can be approximated as gL = cos((p+1)π/4) and gR = sin((p+1)π/4); therefore gL² + gR² = 1. The 0.2 Hz default yields a period T = 1/fL = 5 s. Modulation is sampled at the Web Audio render quantum and interpolated by the browser's AudioParam engine.",
    tip: "Keep the sweep depth below 100% for subtle movement, and use headphones to evaluate the effect.",
    params: [RANGE("rate", "LFO rate", 0.05, 1, 0.05, 0.2, "Hz"), RANGE("depth", "Pan depth", 0, 100, 1, 100, "%")]
  },
  {
    slug: "vocal-remover", name: "Vocal Remover", category: "audio", input: "audio/*",
    sub: "Reduce center-panned vocals with left-minus-right phase cancellation.", spec: "Stereo phase inversion + center-channel cancellation",
    mech: "Many stereo mixes place lead vocals in the phantom center by sending nearly identical content to left and right channels. The remover inverts one channel's polarity and sums the pair. Center-correlated content cancels, while side-panned material remains. This is a simple matrix operation on decoded PCM rather than source separation, so stereo reverbs, doubled vocals and wide vocal effects may survive. Mono input cannot provide the channel difference needed for cancellation.",
    math: "For each sample n, the side estimate is y[n] = (L[n] − R[n])/2. If L[n] = R[n], the result is zero; if the channels differ, the residual remains. In matrix form the operation is [1/2, −1/2]·[L,R]ᵀ. The transform can also remove centered bass and kick, and any phase mismatch limits null depth. This is not neural source separation and cannot reconstruct musical content hidden under the vocal.",
    tip: "Use a stereo studio mix. If the result loses too much kick or bass, use a different source or restore low frequencies in an editor.",
    params: []
  },
  {
    slug: "volume-booster-600", name: "Volume Booster 600%", category: "audio", input: "audio/*",
    sub: "Raise quiet audio with a direct linear multiplier of up to six times.", spec: "Linear sample gain up to 600%",
    mech: "The booster multiplies each decoded floating-point sample by a constant. A setting of 200% doubles amplitude; 600% multiplies it by six. The operation is intentionally transparent and does not normalize the file or apply a limiter, so peaks above full scale will be clipped by the 16-bit PCM export. Noise and hum rise by the same gain as the wanted signal. Keep the source available so you can return to the unmodified original if the result distorts.",
    math: "For amplitude multiplier g, decibel gain is G = 20 log10(g). Doubling amplitude adds about 6.02 dB; a six-times multiplier is about 15.56 dB. PCM full scale is normalized to ±1.0, and the WAV quantizer must clamp samples outside that range. This hard limit is distinct from loudness normalization, which targets perceived level, and from a limiter, which changes transient gain near the ceiling.",
    tip: "Use the smallest multiplier that works. A high setting can cause harsh clipping and make background noise prominent.",
    params: [RANGE("gain", "Volume multiplier", 100, 600, 5, 200, "%")]
  },
  {
    slug: "image-compressor-webp", name: "Image Compressor WebP", category: "image", input: "image/*",
    sub: "Reduce image file size in Canvas with adjustable WebP or JPEG quality; PNG is available for lossless output.", spec: "Canvas toBlob WebP/JPEG quality compression",
    mech: "The compressor draws the selected image into Canvas and calls toBlob() with a chosen MIME type and quality factor. WebP and JPEG use lossy coding at quality values below 1; Canvas PNG is a lossless alternative for pixel preservation but may create a larger file. The original file is never overwritten. Browser support determines the exact encoder implementation, so output size and artifacts can differ slightly across engines even at the same slider value.",
    math: "The quality control q is a normalized encoder hint, not a direct bitrate. Lower q generally increases quantization and reduces entropy-coded output size. JPEG transforms blocks into frequency coefficients and quantizes high-frequency detail; WebP's lossy mode uses predictive coding and transform quantization. PNG instead filters rows and applies DEFLATE without discarding pixel values. The Canvas API converts the decoded image to its internal color representation before encoding.",
    tip: "Compare the downloaded file at its intended display size. Choose PNG when transparency or exact pixels matter more than file size.",
    params: [RANGE("quality", "Compression quality", 30, 100, 1, 82, "%"), SELECT("format", "Output format", ["image/webp", "image/jpeg", "image/png"], "image/webp")]
  },
  {
    slug: "slowed-reverb-maker", name: "Slowed + Reverb Maker", category: "audio", input: "audio/*",
    sub: "Slow a track, lower its pitch and add a simulated feedback-delay tail.", spec: "Speed reduction + feedback-delay reverb",
    mech: "The tool first resamples the PCM buffer at a lower rate, making it longer and lowering pitch, then mixes in short feedback delays. Several delay taps create repeated reflections; the feedback coefficients decay each repeat, approximating a small-room or dreamy reverb tail without a remote effect service. The export includes additional tail time, so the resulting WAV can be longer than the slowed dry track. This is a compact delay network rather than a physical room model.",
    math: "For speed ratio r below one, output sample i reads source position i·r, giving duration T′ = T/r and pitch shift 12 log2(r) semitones. A feedback delay can be described as y[n] = x[n] + g y[n−D], where D is delay samples and |g| < 1 ensures a decaying echo. Delay time is D/fs seconds. The wet control mixes the delayed signal with the dry path; high feedback and long tails increase both duration and peak level.",
    tip: "Keep the wet level moderate for vocals. The slow-down also changes pitch; use tempo-speed-changer when pitch must stay stable.",
    params: [RANGE("speed", "Playback speed", 0.6, 1, 0.01, 0.8, "×"), RANGE("wet", "Reverb mix", 0, 70, 1, 35, "%"), RANGE("delay", "Delay time", 120, 600, 10, 320, "ms")]
  },
  {
    slug: "extract-audio-from-video", name: "Extract Audio from Video", category: "video-audio", input: "video/*",
    sub: "Decode a local MP4 or WebM soundtrack through the browser and export a PCM WAV.", spec: "Local video playback → AudioContext stream → 16-bit PCM WAV",
    mech: "Video containers are not universally accepted by decodeAudioData as raw audio. This page therefore loads the local video in a media element, routes its sound through Web Audio to a MediaStreamDestination, records that in-memory stream with MediaRecorder, and decodes the recorded audio to PCM with AudioContext. Playback occurs locally at normal speed, so extraction takes approximately the video duration. The captured media is not posted to MileyMusic; browsers without the required MediaRecorder or codec support will report a clear error.",
    math: "At sample rate fs, duration T and C channels, decoded float PCM uses approximately 4·fs·T·C bytes. Ten minutes of 48 kHz stereo float audio occupies about 230 MB before export. The final 16-bit WAV is about 2·fs·T·C bytes, excluding its small header. Codec decoding reconstructs samples from AAC, Opus or another supported stream, but it cannot restore information removed by the original lossy encoder.",
    tip: "Large videos require substantial RAM and real-time playback. Try a shorter clip if the browser runs low on memory.",
    params: []
  },
  {
    slug: "video-to-gif-converter", name: "Video to GIF Converter", category: "video-gif", input: "video/*",
    sub: "Sample local video frames on Canvas and compile an animated GIF in browser memory.", spec: "Canvas frame sampler + 256-color GIF/LZW encoder",
    mech: "The converter seeks through the selected local video at a controlled frame interval, draws each frame to a downscaled Canvas, quantizes RGB pixels to a compact 3-3-2 palette, and encodes the indexed frames using GIF LZW codes. Frame rate, duration and output width are bounded to keep memory use manageable. GIF is an 8-bit palette format, so gradients and photographic footage may show banding; it is best for short loops, reactions and simple motion graphics.",
    math: "For frame rate F and duration T, frame count is approximately N = F·T. A 3-3-2 palette stores 3 red bits, 3 green bits and 2 blue bits for 256 total colors. LZW replaces repeated index sequences with dictionary codes of 9–12 bits; the encoder packs those codes least-significant-bit first into GIF data sub-blocks. The uncompressed frame memory is width·height·N bytes after palette indexing, so reducing width or frame rate sharply reduces size.",
    tip: "Short clips at 6–10 frames per second and 320–480 pixels wide usually balance motion and file size.",
    params: [RANGE("fps", "Frames per second", 2, 12, 1, 8, "fps"), RANGE("duration", "Maximum duration", 1, 10, 1, 5, "s"), RANGE("width", "Output width", 160, 640, 16, 480, "px")]
  },
  {
    slug: "pitch-shifter-studio", name: "Pitch Shifter Studio", category: "audio", input: "audio/*",
    sub: "Transpose a recording by semitones using AudioBufferSourceNode playback-rate scaling.", spec: "AudioBufferSourceNode playbackRate · ±12 semitones",
    mech: "The pitch shifter sets the playbackRate of an AudioBufferSourceNode inside an OfflineAudioContext. This is high-quality browser resampling, but it changes duration as well as pitch: a higher note plays faster and a lower note plays slower. The rendered buffer is produced locally, and the source file is untouched. It is intentionally a tape-style shifter rather than a formant-preserving vocal processor, so voices become brighter or darker with the transposition.",
    math: "A shift of s semitones uses ratio r = 2^(s/12). The new frequency is f′ = r·f and the approximate duration is T′ = T/r. One semitone is a ratio of about 1.05946; twelve semitones doubles frequency and halves duration. Playback-rate resampling uses interpolation between input samples, while anti-alias filtering is handled by the browser's audio renderer when required.",
    tip: "Stay near ±3 semitones for natural speech. Large shifts intentionally produce a more synthetic result.",
    params: [RANGE("semitones", "Pitch shift", -12, 12, 1, 2, "semitones")]
  },
  {
    slug: "reverse-audio-magic", name: "Reverse Audio Magic", category: "audio", input: "audio/*",
    sub: "Reverse each channel's in-memory PCM sample order for backward effects and transitions.", spec: "Per-channel Float32Array sample reversal",
    mech: "The reverse tool clones every decoded PCM channel and reverses the sample order in memory. No time-stretch or codec is involved; attacks become decays, cymbal tails swell into hits, and the clip's duration and sample rate remain unchanged. The exported WAV is a new file, leaving the original intact. Reversing stereo channels independently preserves their spatial relationship, including phase and panning differences.",
    math: "For a channel x[n] of N samples, the reversed signal is y[n] = x[N−1−n]. The magnitude spectrum remains the same for real-valued data, while phase changes and temporal envelopes are mirrored. A sample at time t moves to approximately T−t, where T = N/fs. This deterministic operation runs in O(N) time and requires one additional buffer per channel.",
    tip: "Trim a short phrase before reversing to make risers, reverse cymbals or vocal swells without exporting a huge track.",
    params: []
  },
  {
    slug: "nightcore-generator", name: "Nightcore Generator", category: "audio", input: "audio/*",
    sub: "Create a bright, faster nightcore-style edit with 1.25× speed and matching pitch acceleration.", spec: "1.25× AudioBufferSource playback rate",
    mech: "Nightcore applies a playback-rate increase to the whole decoded buffer. At the default 1.25× setting, music becomes faster, pitch rises and total duration shrinks to 80% of the source. The result is rendered with an OfflineAudioContext and exported locally as WAV. This classic speed-up effect is intentionally not pitch-preserving; vocals and instruments both move upward together.",
    math: "At speed ratio r = 1.25, duration is T′ = T/r = 0.8T. Pitch rises by 12 log2(r), approximately 3.86 semitones or 386 cents. A 440 Hz tone becomes 550 Hz. Since sample-rate conversion changes the entire spectrum, the Nyquist limit and source bandwidth still constrain the highest output frequencies; lossy source artifacts may become more noticeable after acceleration.",
    tip: "Try 1.15× to 1.35× for a lighter effect; preview the vocal before exporting a full song.",
    params: [RANGE("speed", "Speed", 1.05, 1.6, 0.01, 1.25, "×")]
  },
  {
    slug: "audio-noise-cleaner", name: "Audio Noise Cleaner", category: "audio", input: "audio/*",
    sub: "Reduce low rumble with a high-pass filter and suppress quiet noise between phrases with a gate.", spec: "High-pass voice filter + smoothed noise gate",
    mech: "The cleaner first applies a second-order high-pass biquad to attenuate low-frequency handling noise, HVAC rumble and plosives. A level detector then estimates the short-term envelope; below the threshold it smoothly reduces gain, while a faster attack opens the gate when speech returns. Filtering and gating operate on decoded PCM in the browser. A gate cannot separate noise that overlaps speech in level or frequency, so it is most useful for quiet pauses rather than continuous hiss.",
    math: "A Butterworth-style high-pass has a −3 dB corner at fc and rolls off about 12 dB per octave above the second-order stop-band slope. Gate threshold T in linear amplitude is 10^(dB/20). The envelope follower uses attack and release coefficients α = exp(−1/(fs·τ)); smoothed gain avoids abrupt switching and zipper noise. Because speech fundamentals and noise vary by microphone, threshold and cutoff must be chosen conservatively.",
    tip: "Start around 80 Hz for spoken voice. Set the gate just above the room-noise floor to avoid chopping soft syllables.",
    params: [RANGE("cutoff", "High-pass cutoff", 40, 300, 5, 80, "Hz"), RANGE("threshold", "Gate threshold", -75, -20, 1, -48, "dBFS")]
  },
  {
    slug: "audio-trimmer-cutter", name: "Audio Trimmer & Cutter", category: "audio", input: "audio/*",
    sub: "Cut audio to sample-index boundaries and add tiny fades to avoid clicks.", spec: "PCM millisecond slicing + edge fades",
    mech: "The trimmer converts the selected start and end times into integer sample positions, copies that range from every channel, and applies a short fade at both boundaries. Slicing the decoded buffer does not require re-encoding an intermediate MP3, and the final export is a 16-bit PCM WAV. The interface constrains the end time to the loaded duration and rejects an empty or backwards selection.",
    math: "At sample rate fs, a time t maps to index n = round(t·fs). A segment from t0 to t1 contains approximately N = (t1−t0)fs samples per channel. A discontinuity at a nonzero cut point has broadband energy and is heard as a click; a linear fade multiplies edge samples by a ramp w[n] between zero and one. Fade length is kept short so it removes clicks without noticeably changing the edit.",
    tip: "Zoom in on a transient by listening to the preview; leave a small natural decay after the final word or note.",
    params: [RANGE("start", "Start", 0, 600, 0.001, 0, "s", { duration: true }), RANGE("end", "End", 0, 600, 0.001, 30, "s", { duration: true })]
  },
  {
    slug: "mp3-to-wav-lossless", name: "MP3 to WAV Lossless Converter", category: "audio", input: "audio/*",
    sub: "Decode MP3 or another browser-supported audio file and package the result as 16-bit PCM WAV.", spec: "Native browser decode + RIFF/WAVE 16-bit PCM",
    mech: "The browser's media decoder reconstructs PCM samples from an MP3 bitstream; the worker page then writes those samples into a RIFF/WAVE container. The WAV export avoids another lossy encoding step and is convenient for editing, but converting an MP3 to WAV cannot restore information discarded during the original MP3 encode. No file is uploaded by MileyMusic, and the user controls the locally generated download.",
    math: "For sample rate fs, bit depth b, channel count C and duration T, uncompressed size is approximately fs·b·C·T/8 bytes. Three minutes of 44.1 kHz, 16-bit stereo PCM is about 31.8 MB. A WAV header records the format tag, sample rate, byte rate, block alignment and data size; samples are interleaved little-endian signed integers. Decoding changes representation, not the source's original fidelity.",
    tip: "Use the WAV for editing and make any final MP3 encode once, after the mix is complete.",
    params: []
  },
  {
    slug: "screen-recorder-online", name: "Screen Recorder Online", category: "screen", input: "",
    sub: "Capture a browser-approved screen, tab or window with MediaRecorder and download the recording.", spec: "getDisplayMedia + MediaRecorder · local WebM capture",
    mech: "The recorder asks the browser for a display-capture stream only after a direct user action. The browser's native picker lets you choose a screen, window or tab; MediaRecorder collects encoded chunks in memory and creates a WebM download when you stop. Audio capture is included only if the browser and selected source provide it. The page never sends the capture stream to a server, and browser UI may display a persistent sharing indicator while recording.",
    math: "A MediaStream contains timed video frames and optionally audio tracks. MediaRecorder encodes those tracks at a target bitrate; file size is roughly bitrate·duration/8, so a 6 Mb/s video for one minute is about 45 MB before container overhead. Actual size depends on motion, browser codec and selected display resolution. Capture APIs require a secure context and explicit user permission, and operating-system policies can restrict which sources are offered.",
    tip: "Select the correct tab or window in the browser picker and stop sharing when the recording is complete.",
    params: [RANGE("bitrate", "Video bitrate", 1, 12, 1, 6, "Mbps")]
  },
  {
    slug: "lofi-hiphop-maker", name: "Lo-Fi Hip-Hop Maker", category: "audio", input: "audio/*",
    sub: "Add a dusty texture with sample-and-hold downsampling, bit-depth reduction and a low-pass filter.", spec: "Bitcrusher + sample-rate reduction + low-pass",
    mech: "The lo-fi processor holds each selected sample for a short interval, quantizes its amplitude to fewer levels, and then applies a low-pass filter to soften harsh aliasing. These three stages simulate limited converter resolution rather than a specific tape machine. The processing stays local; lowering bit depth increases quantization grain, while a stronger hold factor creates digital aliasing and a more obvious vintage-game texture.",
    math: "For b-bit signed quantization, the step size is approximately Δ = 2/2^b and ideal full-scale SNR is about 6.02b + 1.76 dB for a full-scale sine. Holding every D-th sample reduces the effective sample rate to fs/D and the Nyquist frequency to fs/(2D). Frequencies above that reduced Nyquist limit fold into lower frequencies unless filtered, which is part of the intentional lo-fi character.",
    tip: "Try 8-bit depth, a downsample factor of four and a 3 kHz low-pass for a recognizable but controlled texture.",
    params: [RANGE("bits", "Bit depth", 4, 12, 1, 8, "bit"), RANGE("downsample", "Hold factor", 1, 12, 1, 4, "×"), RANGE("cutoff", "Low-pass cutoff", 1500, 6000, 50, 3000, "Hz")]
  },
  {
    slug: "ringtone-maker-iphone", name: "iPhone Ringtone Maker", category: "audio", input: "audio/*",
    sub: "Select a mobile-friendly clip of up to 30 seconds and export a clean WAV with edge fades.", spec: "30-second window slice + click-prevention fades",
    mech: "The ringtone maker selects a start point and copies a window up to 30 seconds long, then applies short fades at the beginning and end. The output is a broadly compatible PCM WAV; it is not an M4R/AAC encoder, so Apple-device users may need to import or convert the WAV in Finder, Music or GarageBand to install it as a ringtone. The selected source remains unchanged and processing runs entirely in tab memory.",
    math: "A 30-second clip at 44.1 kHz stereo has 1,323,000 frames and about 5.29 MB of 16-bit PCM payload. Start and end are converted to sample indices with n = round(t·fs). A fade of F seconds uses Nf = F·fs samples and a linear gain ramp to reduce abrupt discontinuities. The platform ringtone limit can vary by workflow, so the UI caps this editing window at 30 seconds.",
    tip: "Choose a clear hook with a small lead-in. For an iPhone ringtone file, use Apple's supported import workflow after downloading the WAV.",
    params: [RANGE("start", "Start", 0, 600, 0.01, 0, "s", { duration: true }), RANGE("length", "Clip length", 5, 30, 1, 30, "s"), RANGE("fade", "Fade in/out", 0, 2, 0.05, 0.25, "s")]
  },
  {
    slug: "tempo-speed-changer", name: "Tempo & Speed Changer", category: "audio", input: "audio/*",
    sub: "Change playback tempo independently from pitch with a local WSOLA-style overlap-add routine.", spec: "Pitch-preserving time stretch · WSOLA correlation alignment",
    mech: "The tempo changer divides PCM into overlapping frames, places frames at a tempo-scaled analysis hop, and searches a short neighborhood for a waveform segment that best matches the existing overlap. It then overlap-adds the aligned windows to reduce phase discontinuities. This WSOLA-style process changes duration while approximately preserving pitch, unlike simple playback-rate changes. The method is optimized for general audio, not extreme slow motion or isolated transients.",
    math: "For tempo ratio r, a value below one lengthens the output to approximately T/r and a value above one shortens it. With synthesis hop Hs, the nominal analysis hop is Ha = r·Hs. A correlation search chooses offset δ that maximizes Σ x[p+δ+i]·x[q+i] over the overlap region. Window normalization divides by the sum of active window weights, limiting amplitude dips at frame boundaries.",
    tip: "Stay near 70–140% for the cleanest results. Preview percussion because transients can smear at extreme settings.",
    params: [RANGE("tempo", "Tempo", 50, 150, 1, 100, "%")]
  },
  {
    slug: "svg-to-png-converter", name: "SVG to PNG Converter", category: "svg", input: "image/svg+xml,.svg",
    sub: "Rasterize an SVG into a high-DPI PNG with a user-selected Canvas scale factor.", spec: "SVG rasterization + high-DPI Canvas export",
    mech: "The converter opens the selected SVG as a local image, reads its intrinsic dimensions, and draws it to a new Canvas at the requested scale. Raster dimensions are capped to protect browser memory; the resulting PNG preserves transparency and is emitted through Canvas toBlob(). SVG text, paths and gradients are rasterized by the browser's vector renderer. External resources referenced by an SVG may be restricted by browser security, so self-contained SVG files are the most reliable input.",
    math: "If the source vector viewport is W×H and scale factor s, the raster target is approximately (sW)×(sH) pixels. Doubling both dimensions creates four times as many pixels and about four times the raw RGBA memory. Canvas stores 8-bit channels per pixel before PNG encoding; PNG applies reversible row filters and DEFLATE compression, so its decoded pixel values are lossless relative to the rasterized Canvas result, not to an infinitely scalable vector source.",
    tip: "Use 2× or 3× for crisp UI assets, and check the output dimensions before using very large SVG viewports.",
    params: [RANGE("scale", "Raster scale", 1, 4, 0.25, 2, "×")]
  },
  {
    slug: "podcast-voice-enhancer", name: "Podcast Voice Enhancer", category: "audio", input: "audio/*",
    sub: "Clean spoken-word recordings with an 80 Hz rumble cut and a gentle 2.5 kHz presence lift.", spec: "80 Hz high-pass + 2.5 kHz presence biquad",
    mech: "The voice enhancer cascades a high-pass biquad to reduce low-frequency handling rumble and a peaking EQ band around 2.5 kHz to improve articulation. Both filters are rendered through the browser's offline audio graph at the source sample rate. The effect does not remove room echo, plosives above the cutoff or broadband hiss, and a presence boost can emphasize sibilance. Conservative settings preserve natural voice tone.",
    math: "A second-order high-pass response is near −3 dB at its cutoff and rolls off below it. A peaking equalizer centered at f0 uses a gain parameter in dB and quality factor Q to set its bandwidth; approximate bandwidth is BW ≈ f0/Q for a narrow band. Speech fundamentals commonly occupy roughly 80–300 Hz, while consonant intelligibility spans a wider midrange including 2–4 kHz, so filter choices should be matched to the speaker and microphone.",
    tip: "Keep the presence boost modest and listen for harsh S sounds. A compressor or limiter can be applied later in a DAW.",
    params: [RANGE("highpass", "Rumble cut", 40, 160, 5, 80, "Hz"), RANGE("presence", "Presence at 2.5 kHz", 0, 9, 0.5, 4, "dB")]
  },
  {
    slug: "audio-normalizer", name: "Audio Normalizer", category: "audio", input: "audio/*",
    sub: "Scale the largest sample peak to a selected ceiling, including 0.0 dBFS.", spec: "Peak normalization to 0.0 dBFS ceiling",
    mech: "The normalizer scans every channel for the largest absolute sample, calculates one constant gain and multiplies the whole recording by that value. It preserves relative dynamics because quiet and loud samples receive identical gain. The default ceiling is 0.0 dBFS, the maximum representable sample peak; users can select a lower ceiling for additional headroom. Peak normalization does not measure perceived loudness or guarantee protection from inter-sample peaks after later lossy encoding.",
    math: "Given peak P = max|x[n]| and ceiling C dBFS, target amplitude is A = 10^(C/20) and gain is g = A/P. The normalized signal is y[n] = g·x[n]. If P is zero, gain is undefined and the tool reports a silent-file error. Sample peak is measured at stored sample instants; reconstructed analog peaks can fall between samples, which is why delivery workflows often leave a margin such as −1 dBTP.",
    tip: "Use 0 dBFS for a strict sample-peak target; choose a lower ceiling before lossy encoding or downstream processing.",
    params: [RANGE("ceiling", "Peak ceiling", -6, 0, 0.1, 0, "dBFS")]
  }
];

const HUB = {
  hub: true, slug: "", name: "MileyMusic Audio, Image & Speech Tools", category: "suite", input: "",
  sub: "Free browser-based audio, image, speech and video tools with local file processing and no account required.",
  spec: TOOLS.length + " browser-native media tools",
  mech: "MileyMusic is a collection of browser-native media utilities. Audio files are decoded to floating-point PCM and processed with Web Audio nodes or typed-array routines; images are drawn to Canvas and edited as pixel matrices; video tools use browser media elements, Canvas sampling and MediaRecorder. Output files are compiled as WAV, PNG, GIF, WebM, or text according to the selected tool. The Cloudflare Worker serves the application and documentation but has no file-upload endpoint. Browser APIs are capability-dependent, and some features, such as microphone recognition or screen capture, ask for explicit permission.",
  math: "The suite combines sample-domain operations such as y[n] = g·x[n], filter operations described by H(z), and image transforms over an RGBA matrix I(x,y,c). Audio tools respect the Nyquist frequency fs/2 and PCM quantization limits; image tools clamp channel values to [0,255] and budget memory proportional to width×height×4. Video frame sampling trades temporal resolution against output size. Local processing removes network transfer and server queues, but computation time and available memory still depend on the user's device.",
  tip: "Choose a tool, add a file when required, review its controls and use Process & Download to create the result locally.",
  params: []
};

const MODIFIERS = [
  { slug: "online-free", label: "Online Free", paragraph: name => "Use " + name + " online for free without installing software or creating an account. The browser loads the interface and runs the supported processing on your device. There is no paid export tier or watermark. Compute time, memory and supported codecs depend on the selected browser and hardware, and tools that use browser speech or screen APIs still require their normal permission prompts." },
  { slug: "lossless", label: "Lossless", paragraph: name => "The lossless workflow for " + name + " depends on the chosen output mode. WAV and PNG are available where appropriate for uncompressed PCM or pixel-preserving output; WebP, JPEG and GIF are inherently palette- or quantization-limited options. MileyMusic does not claim that converting an already-lossy source restores discarded information. Keep the original file and select a lossless-capable format when fidelity is more important than size." },
  { slug: "high-quality", label: "High Quality", paragraph: name => "For a high-quality " + name + " result, start with the highest-quality original you have, avoid unnecessary format conversions, and choose conservative processing settings. Audio resampling, bit depth, image pixel dimensions and video frame rate each affect the result differently. Preview the output at its final playback or display size, check for clipping, banding or edge halos, and retain the untouched source so you can compare changes objectively." },
  { slug: "for-mobile", label: "for Mobile", paragraph: name => "The mobile workflow for " + name + " uses touch-friendly controls and local browser APIs. Large media files can exceed phone memory, especially when decoded PCM or full-resolution Canvas pixels require several times the original file size. Prefer shorter audio clips, modest image dimensions and brief video segments; keep the page open until the download completes. Safari and Android browsers expose different codecs and permissions, so feature support can vary by device." }
];

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function jsonSafe(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, function (c) {
    return { "<": "\\u003c", ">": "\\u003e", "&": "\\u0026", "\u2028": "\\u2028", "\u2029": "\\u2029" }[c];
  });
}

function theoryFor(tool) {
  const n = tool.name;
  return [
    ["Sampling and the Nyquist–Shannon theorem", "Digital audio represents a continuous pressure waveform as discrete pulse-code-modulation samples. The sampling rate fs gives the number of samples recorded each second; common audio rates are 44.1 kHz and 48 kHz. The Nyquist–Shannon sampling theorem says a band-limited signal can be reconstructed when it is sampled above twice its highest frequency, with a practical anti-alias filter applied before conversion. At 44.1 kHz, the Nyquist limit is 22.05 kHz. " + n + " preserves the source sample rate for normal processing and respects that limit when setting filter frequencies or resampling. Images and video use a different sampling grid: pixels sample spatial color, while video frames sample motion over time. In every case, the finite sample grid bounds detail; processing can reshape measured values but cannot recover detail that was never captured."],
    ["Fourier analysis and frequency-domain reasoning", "The discrete Fourier transform decomposes a block x[n] into complex frequency bins X[k] = Σ x[n]e^(−j2πkn/N). A fast Fourier transform computes the same transform in roughly O(N log N) operations, making it practical for spectral analysis. Bin spacing is fs/N; larger windows improve frequency resolution but smear changes that happen quickly in time. Equalizers and filters are often easier to understand by their frequency response H(f), while the actual browser pipeline processes samples in the time domain. For a linear time-invariant system, convolution with the impulse response h[n] corresponds to multiplication by H(f). " + n + " uses the appropriate domain for its task: audio effects work on sample arrays or filter graphs, whereas Canvas image operations compare neighboring pixel values rather than audio frequency bins."],
    ["PCM bit depth, quantization and WAV structure", "Floating-point PCM provides headroom for intermediate arithmetic, but the final WAV exporter writes signed 16-bit linear PCM. Sixteen bits provide 65,536 integer codes; ideal full-scale sine signal-to-quantization-noise ratio is approximately 6.02b + 1.76 dB, or about 98 dB for b = 16. Dither adds a very quiet random signal before rounding so quantization error is less correlated with the waveform. A RIFF/WAVE file contains a header describing format, channels, sample rate, byte rate and data size, followed by little-endian interleaved samples. WAV is lossless as a container for those exported samples, but it cannot undo an MP3's earlier information loss. " + n + " creates output from the decoded values currently in memory, and file size grows with duration, channels, sample rate and bit depth."],
    ["Canvas matrices, color channels and memory", "Canvas 2D exposes an ImageData object whose pixels are arranged as RGBA bytes: four consecutive 8-bit channel values for each pixel. A width W and height H image therefore needs about 4WH bytes for one pixel buffer, often more while a source, working copy and output coexist. Contrast is a point transform applied independently to color channels; sharpening and edge detection use a spatial neighborhood, often called a convolution kernel. Chroma thresholding measures color distance and can use edge connectivity to avoid removing isolated foreground regions. " + n + " keeps the selected file local, but high-resolution images can still consume substantial device memory. Scaling to an appropriate output dimension, checking alpha transparency and retaining the original are practical safeguards for client-side editing." ]
  ];
}

function stepsFor(tool) {
  const fileInstruction = tool.category === "screen" ? "No file is required for capture; the browser will ask you to choose a screen, tab or window." : tool.category === "tts" ? "Enter or paste text in the speech field; a text file can also be loaded." : tool.category === "speech" ? "Press Start Transcription and allow microphone access; the SpeechRecognition API listens live rather than decoding a selected audio file." : "Drop a supported file into the intake area or click it to open the local file picker. The File API reads the source into tab memory; there is no MileyMusic upload request.";
  const options = (tool.params || []).filter(p => p.type === "range").map(p => p.label.toLowerCase()).slice(0, 3).join(", ") || "the available mode and browser controls";
  return [
    ["Prepare the source", fileInstruction + " Confirm the format and duration before processing. Browser codec support is not identical across platforms, and long stereo audio can expand to hundreds of megabytes after decoding. For a sensitive recording, the site's worker does not receive its media bytes; for microphone recognition or screen capture, review the browser's own permission and provider notices."],
    ["Set the controls", "Adjust " + options + " to match the source and desired result. Sliders update their read-outs immediately, while the transform runs only when you preview or export. Start with conservative values: large gain, aggressive thresholds, high sharpness and extreme time changes can introduce clipping, edge halos, missing details or artifacts. The original file is never overwritten, so you can safely repeat the operation from the same source."],
    ["Preview and verify", "Use Preview when available to hear or inspect the transformed result before committing to a download. Compare the result with the source at the same loudness and display scale; louder audio can seem better even when it is clipped, and a small image may hide compression artifacts. For a long render, keep the tab open and avoid closing the browser while the local operation is running. The status field reports the current stage and any unsupported browser capability."],
    ["Process and download", "Choose Process & Download to compile the output in local memory and trigger the browser download. Audio exports as 16-bit PCM WAV; image and video tools use their stated PNG, WebP, JPEG, GIF or WebM format, and text tools download a transcript or script. Check the file extension and size after saving. Keep an untouched source copy and perform any final distribution encode only once at the end of the workflow."]
  ];
}

function faqsFor(tool) {
  const name = tool.name;
  return [
    {
      q: "Does " + name + " upload or store my media?",
      a: "MileyMusic's Cloudflare Worker serves the page and has no media-upload endpoint; the local audio, image and video processors read a user-selected File into browser memory, transform it in the tab and create a Blob download. The site does not receive those media bytes or store the output. This is a statement about the tool's media pipeline, not a promise that every browser API is offline: Web Speech Recognition may use a browser-vendor service according to that browser's policy, and advertisements may contact their own providers when configured. Screen capture is selected and controlled by the browser. Close the tab to release in-memory buffers, and review operating-system or browser permission prompts before sharing a microphone or display."
    },
    {
      q: "Which browser APIs make " + name + " work?",
      a: "Depending on the tool, the page uses File and Blob for local input and download, Canvas 2D for image pixels and video frames, Web Audio and OfflineAudioContext for decoding and DSP, MediaRecorder for local recording, or the Web Speech APIs for recognition and synthesis. These APIs are implemented by the browser and are not equally available on every device. AudioContext may need a user gesture before playback; getDisplayMedia and microphone access require HTTPS and an explicit permission action. If a browser lacks a required codec or constructor, the page reports that capability gap rather than uploading the file to a fallback server."
    },
    {
      q: "Is the output truly lossless, and what does the file contain?",
      a: "Lossless describes a particular representation, not the complete history of the source. The audio tools write a RIFF/WAVE container with 16-bit signed PCM samples and no additional lossy codec stage; quantization from floating point to 16-bit is still a precision reduction. PNG is lossless relative to the rasterized Canvas pixels, while JPEG and lossy WebP discard image detail and GIF reduces frames to a 256-color palette. A WAV made from MP3 cannot recover the MP3 information that was discarded during its original encode. Choose a format suited to the task and keep the original as a reference."
    },
    {
      q: "How does local processing compare with cloud converters?",
      a: "Local processing has 0 ms of upload and server-queue latency: no media transfer needs to finish before the browser starts work. Actual compute time is not zero; it depends on the file, codec, CPU, GPU support, memory and algorithm. A cloud converter can use powerful hardware but adds upload time, queueing and a result download, and it receives a copy of the media. MileyMusic does not charge for the listed tools and does not retain uploaded media because the application does not upload it. For very large files, a desktop editor may be a better fit than a phone browser with limited memory."
    }
  ];
}

const COMPARISON = [
  ["Network and queue latency", "0 ms media-upload or server-queue delay; on-device compute time still varies", "Upload, queue, server processing and a second download add delay"],
  ["Media privacy", "100% local with respect to the media bytes processed by MileyMusic; browser speech providers may have separate policies", "A server receives a copy of each uploaded file; retention policies differ"],
  ["Price and capacity", "Free to use; practical limits are the device's memory and browser codecs", "Server, bandwidth and storage costs often lead to quotas, paid tiers or file-size limits"],
  ["Processing behavior", "Web Audio, Canvas and native browser APIs; output is created in the current tab", "Remote codec versions and queue load vary by provider"],
  ["Offline use", "Already-loaded local operations do not need a media upload", "Usually requires a live connection for upload and download"]
];

const CSS = `:root{--bg:#0a0b10;--card:#11141f;--bd:#1e2336;--text:#f8fafc;--muted:#9aa5b8;--purple:#a855f7;--pink:#d946ef;--mint:#06b6d4;--good:#a7f3d0}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(ellipse 58% 38% at 10% 0,rgba(168,85,247,.2),transparent 72%),radial-gradient(ellipse 48% 36% at 92% 8%,rgba(6,182,212,.14),transparent 70%),var(--bg);background-attachment:fixed;color:var(--text);font:16px/1.72 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
a{color:var(--mint);text-decoration:none}a:hover{text-decoration:underline}.wrap{width:min(1100px,100% - 32px);margin:0 auto}
header.top{position:sticky;top:0;z-index:10;background:rgba(10,11,16,.88);border-bottom:1px solid var(--bd);backdrop-filter:blur(12px)}header.top .wrap{height:62px;display:flex;align-items:center;justify-content:space-between;gap:18px}.logo{font-weight:850;color:#fff;font-size:1.22rem;letter-spacing:-.04em}.logo b{background:linear-gradient(90deg,var(--purple),var(--pink));background-clip:text;color:transparent}nav{display:flex;gap:18px}nav a{color:var(--muted);font-size:.92rem}
.hero{text-align:center;padding:44px 0 16px}h1{font-size:clamp(1.85rem,5vw,3.2rem);line-height:1.12;letter-spacing:-.04em;margin:0 0 14px;color:#fff}h2{font-size:1.45rem;line-height:1.3;color:#fff;margin:0 0 12px}h3{font-size:1.08rem;line-height:1.4;color:#fff;margin:24px 0 6px}.sub{max-width:780px;margin:0 auto 18px;color:var(--muted);font-size:1.08rem}.badges{display:flex;flex-wrap:wrap;justify-content:center;gap:8px}.badge{display:inline-flex;align-items:center;padding:4px 11px;border:1px solid rgba(6,182,212,.35);border-radius:999px;background:rgba(6,182,212,.08);color:#67e8f9;font-size:.76rem;font-weight:700}
.card{background:rgba(17,20,31,.96);border:1px solid var(--bd);border-radius:17px;padding:clamp(16px,3vw,25px);margin:20px 0;box-shadow:0 14px 44px rgba(0,0,0,.12)}.ws-top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.ws-top h2{font-size:1.08rem;margin:0}.muted,.note{color:var(--muted);font-size:.88rem}select,textarea{color:var(--text);background:#0a0b10;border:1px solid #303750;border-radius:9px;padding:9px 11px;font:inherit}select:focus,textarea:focus,input:focus-visible,button:focus-visible,.drop:focus-visible{outline:2px solid var(--mint);outline-offset:2px}
.drop{border:2px dashed #303750;border-radius:14px;padding:25px 14px;text-align:center;color:var(--muted);cursor:pointer;transition:border-color .18s,background .18s}.drop:hover,.drop:focus,.drop.on{border-color:var(--purple);background:rgba(168,85,247,.07);color:#fff}.drop strong{display:block;color:#fff;font-size:1.04rem}.drop small{display:block;margin-top:4px;font-size:.78rem}.drop.disabled{opacity:.72}
#viz{display:block;width:100%;height:180px;margin:14px 0;border-radius:12px;border:1px solid var(--bd);background:#0b0e17;object-fit:contain}#viz.image-preview{height:auto;max-height:520px;object-fit:contain}.controls{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:12px 22px;margin:10px 0}.ctl{display:grid;grid-template-columns:1fr auto;gap:4px 10px;align-items:center;font-size:.9rem}.ctl label{color:#cbd5e1}.ctl output{color:#fff;font-variant-numeric:tabular-nums}.ctl input[type=range]{grid-column:1/3;width:100%;accent-color:var(--purple)}.special{margin:12px 0}.special label{display:block;margin:8px 0 5px;color:#cbd5e1;font-weight:650}.special textarea{width:100%;min-height:120px;resize:vertical}.special .mini-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.preview-output img{display:block;max-width:100%;max-height:420px;margin:12px auto;border-radius:10px;border:1px solid var(--bd)}
.actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px}.btn{border:1px solid #303750;background:#171b2b;color:#fff;border-radius:10px;padding:11px 17px;font:700 .92rem/1.2 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer;transition:transform .14s,border-color .14s,filter .14s}.btn:hover{border-color:var(--purple);transform:translateY(-1px)}.btn.primary{border:0;background:linear-gradient(100deg,var(--purple),var(--pink));box-shadow:0 7px 24px rgba(168,85,247,.25)}.btn.primary:hover{filter:brightness(1.12)}.btn:disabled{opacity:.5;cursor:not-allowed;transform:none}#status{margin-left:auto;max-width:100%;text-align:right}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:9px;margin:16px 0 0;padding:0;list-style:none}.facts li{background:#0c0f18;border:1px solid var(--bd);border-radius:10px;padding:10px 12px;font-size:.85rem}.facts b{display:block;color:var(--mint);font-size:.7rem;text-transform:uppercase;letter-spacing:.07em}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,235px),1fr));gap:11px}.grid a{display:block;height:100%;padding:14px;border:1px solid var(--bd);border-radius:12px;background:#0c0f18;color:#dbe4ef}.grid a:hover{border-color:var(--purple);text-decoration:none}.grid b{display:block;color:#fff;margin-bottom:4px}.grid span{display:block;color:var(--muted);font-size:.82rem;line-height:1.5}.pills a{display:inline-block;margin:4px 6px 4px 0;padding:5px 11px;border:1px solid var(--bd);border-radius:99px;color:#cbd5e1;font-size:.82rem}details{padding:12px 0;border-top:1px solid var(--bd)}summary{cursor:pointer;font-weight:700;color:#fff}table{width:100%;border-collapse:collapse;font-size:.9rem;margin-top:12px}th,td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--bd);vertical-align:top}th{color:#fff;background:#0d1019}td:nth-child(2){color:var(--good)}td:nth-child(3){color:var(--muted)}.table-wrap{overflow-x:auto}.ad{min-height:8px;margin:12px 0;text-align:center}footer{margin-top:40px;padding:26px 0 42px;border-top:1px solid var(--bd);color:var(--muted);font-size:.86rem}footer p{margin:7px 0}.note{margin:8px 0 0}.tag{color:var(--mint)}
@media(max-width:640px){.wrap{width:min(100% - 22px,1100px)}header.top .wrap{height:56px}nav{gap:10px}nav a{font-size:.8rem}.hero{padding:32px 0 12px}.card{margin:14px 0;border-radius:14px}.drop{padding:22px 10px}.actions .btn{flex:1 1 auto}#status{margin:4px 0 0;text-align:left;width:100%}table{min-width:680px}.ws-top{align-items:flex-start}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*:before,*:after{transition:none!important}}
`;

const CLIENT = String.raw`(function(){
'use strict';
var TOOLS=__CLIENT_TOOLS__,INIT=__CLIENT_INIT__;
var $=function(id){return document.getElementById(id)};
var cv=$('viz'),ctx=cv.getContext('2d'),drop=$('drop'),fileInput=$('file'),controlBox=$('controls'),specialBox=$('specialControls');
var tool=findTool(INIT.slug)||TOOLS[0],audioData=null,imageSource=null,imageOriginal=null,imageWidth=0,imageHeight=0,currentFile=null,videoUrl=null,videoMeta=null;
var vals={},sourceNode=null,animationId=0,recognition=null,transcriptText='',recorder=null,recordingStream=null,recordingChunks=[],recordingStopHandler=null,ttsVoices=[],previewUrl=null;
var MAX_IMAGE_PIXELS=6000000;
function findTool(slug){for(var i=0;i<TOOLS.length;i++){if(TOOLS[i].slug===slug)return TOOLS[i];}return null;}
function setStatus(message){var el=$('status');if(el)el.textContent=message;}
function pauseUI(){return new Promise(function(resolve){if(window.requestAnimationFrame)requestAnimationFrame(function(){resolve();});else setTimeout(resolve,0);});}
function clamp(x,a,b){return Math.max(a,Math.min(b,x));}
function cleanBaseName(name){return String(name||'media').replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]+/gi,'_').slice(0,80)||'media';}
function extensionForMime(mime){if(mime==='image/jpeg')return 'jpg';if(mime==='image/webp')return 'webp';if(mime==='image/gif')return 'gif';if(mime==='image/png')return 'png';if(mime==='text/plain')return 'txt';if(mime.indexOf('video/mp4')===0)return 'mp4';if(mime.indexOf('video/')===0)return 'webm';return 'wav';}
function downloadBlob(blob,name){
  if(!blob)throw new Error('The browser did not create an output file.');
  var url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name||('mileymusic-output.'+extensionForMime(blob.type||''));a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},60000);
}
function setCanvasAudioMode(){cv.classList.remove('image-preview');cv.style.height='180px';cv.width=Math.max(1,Math.floor((cv.clientWidth||760)*(window.devicePixelRatio||1)));cv.height=Math.floor(180*(window.devicePixelRatio||1));}
function drawWave(a){
  if(!a||!a.channels||!a.channels.length)return;
  cv.classList.remove('image-preview');var d=Math.min(window.devicePixelRatio||1,2),w=Math.max(1,Math.floor((cv.clientWidth||760)*d)),h=Math.floor(180*d);cv.style.height='180px';cv.width=w;cv.height=h;
  ctx.fillStyle='#0b0e17';ctx.fillRect(0,0,w,h);ctx.strokeStyle='#263047';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();
  var data=a.channels[0],step=data.length/w;var grad=ctx.createLinearGradient(0,0,w,0);grad.addColorStop(0,'#a855f7');grad.addColorStop(.5,'#d946ef');grad.addColorStop(1,'#06b6d4');ctx.strokeStyle=grad;ctx.lineWidth=1;
  for(var x=0;x<w;x++){var start=Math.floor(x*step),end=Math.max(start+1,Math.floor((x+1)*step)),lo=0,hi=0;for(var i=start;i<end&&i<data.length;i++){if(data[i]<lo)lo=data[i];if(data[i]>hi)hi=data[i];}ctx.beginPath();ctx.moveTo(x,h/2-hi*(h*.45));ctx.lineTo(x,h/2-lo*(h*.45));ctx.stroke();}
}
function drawImagePreview(){
  if(!imageSource)return;cv.classList.add('image-preview');cv.width=imageWidth;cv.height=imageHeight;cv.style.height='auto';ctx.clearRect(0,0,imageWidth,imageHeight);ctx.drawImage(imageSource,0,0,imageWidth,imageHeight);
}
function clearPreviewOutput(){var out=$('previewOutput');if(out)out.innerHTML='';if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}}
function resetLoaded(){
  stopPlayback();if(imageSource&&imageSource.close){try{imageSource.close();}catch(_e){}}
  if(videoUrl){URL.revokeObjectURL(videoUrl);videoUrl=null;}
  currentFile=null;audioData=null;imageSource=null;imageOriginal=null;videoMeta=null;imageWidth=0;imageHeight=0;fileInput.value='';clearPreviewOutput();setCanvasAudioMode();paintPlaceholder();
}
function paintPlaceholder(){
  var d=Math.min(window.devicePixelRatio||1,2),w=Math.max(1,Math.floor((cv.clientWidth||760)*d)),h=Math.floor(180*d);cv.classList.remove('image-preview');cv.style.height='180px';cv.width=w;cv.height=h;ctx.fillStyle='#0b0e17';ctx.fillRect(0,0,w,h);ctx.fillStyle='#64748b';ctx.textAlign='center';ctx.font=Math.max(12,Math.floor(h/13))+'px system-ui';ctx.fillText('Choose a file or use the browser-native control below',w/2,h/2+5);
}
function buildControls(){
  controlBox.innerHTML='';specialBox.innerHTML='';vals={};
  var note=$('toolNote');if(note)note.textContent=tool.tip||'';
  (tool.params||[]).forEach(function(p){
    var row=document.createElement('div');row.className='ctl';var label=document.createElement('label');label.htmlFor='p_'+p.id;label.textContent=p.label;
    if(p.type==='select'){
      var select=document.createElement('select');select.id='p_'+p.id;select.setAttribute('aria-label',p.label);
      (p.options||[]).forEach(function(option){var o=document.createElement('option');o.value=option;o.textContent=option;select.appendChild(o);});
      select.value=p.value;vals[p.id]=select.value;select.addEventListener('change',function(){vals[p.id]=select.value;});row.appendChild(label);row.appendChild(select);controlBox.appendChild(row);return;
    }
    var input=document.createElement('input');input.type='range';input.id='p_'+p.id;input.min=p.min;input.max=p.max;input.step=p.step;input.value=p.value;
    var output=document.createElement('output');output.htmlFor=input.id;
    function update(){vals[p.id]=Number(input.value);output.textContent=String(Math.round(Number(input.value)*100)/100)+(p.unit?' '+p.unit:'');}
    input.addEventListener('input',update);update();row.appendChild(label);row.appendChild(output);row.appendChild(input);controlBox.appendChild(row);
  });
  if(tool.category==='tts')buildTTSControls();
  if(tool.category==='speech')buildSpeechControls();
  syncDurationControls();updateFileAccept();updateActionLabels();
}
function buildTTSControls(){
  var label=document.createElement('label');label.htmlFor='ttsText';label.textContent='Text to speak';var area=document.createElement('textarea');area.id='ttsText';area.maxLength=5000;area.placeholder='Type or paste up to 5,000 characters…';
  var voiceLabel=document.createElement('label');voiceLabel.htmlFor='ttsVoice';voiceLabel.textContent='Voice';var voice=document.createElement('select');voice.id='ttsVoice';voice.setAttribute('aria-label','Speech synthesis voice');
  var empty=document.createElement('option');empty.value='';empty.textContent='Browser default voice';voice.appendChild(empty);
  specialBox.appendChild(label);specialBox.appendChild(area);specialBox.appendChild(voiceLabel);specialBox.appendChild(voice);refreshTTSVoices();
}
function refreshTTSVoices(){
  if(!window.speechSynthesis)return;ttsVoices=window.speechSynthesis.getVoices()||[];var sel=$('ttsVoice');if(!sel)return;var selected=sel.value;while(sel.options.length>1)sel.remove(1);
  ttsVoices.forEach(function(v,i){var o=document.createElement('option');o.value=String(i);o.textContent=v.name+' ('+v.lang+')';sel.appendChild(o);});if(selected)sel.value=selected;
}
if(window.speechSynthesis){window.speechSynthesis.onvoiceschanged=refreshTTSVoices;}
function buildSpeechControls(){
  var p=document.createElement('p');p.className='note';p.textContent='SpeechRecognition listens to your microphone in real time. Browser recognition services may process audio under the browser vendor’s own policy; uploaded audio files are not fed into this API.';specialBox.appendChild(p);
  var buttons=document.createElement('div');buttons.className='mini-actions';var start=document.createElement('button');start.type='button';start.className='btn';start.textContent='Start Transcription';start.addEventListener('click',startRecognition);var stop=document.createElement('button');stop.type='button';stop.className='btn';stop.textContent='Stop Listening';stop.addEventListener('click',stopRecognition);buttons.appendChild(start);buttons.appendChild(stop);specialBox.appendChild(buttons);
  var label=document.createElement('label');label.htmlFor='transcript';label.textContent='Transcript (editable)';var area=document.createElement('textarea');area.id='transcript';area.placeholder='Recognized words will appear here…';area.addEventListener('input',function(){transcriptText=area.value;});specialBox.appendChild(label);specialBox.appendChild(area);
}
function updateFileAccept(){
  var accept=tool.input||'';fileInput.accept=accept;var isNone=tool.category==='screen';if(isNone||tool.category==='speech'){drop.setAttribute('role','note');drop.removeAttribute('tabindex');}else{drop.setAttribute('role','button');drop.setAttribute('tabindex','0');}
  if(isNone){drop.classList.add('disabled');drop.setAttribute('aria-label','File selection is optional; use the screen-recorder action');drop.innerHTML='<strong>No file required for screen recording</strong><small>Choose Process &amp; Download to select a screen, tab or window in your browser</small>';}
  else if(tool.category==='tts'){drop.classList.remove('disabled');drop.setAttribute('aria-label','Choose a text file or enter text below');drop.innerHTML='<strong>Optional: drop a plain-text script here</strong><small>Or type directly into the speech field below</small>';}
  else if(tool.category==='speech'){drop.classList.remove('disabled');drop.setAttribute('aria-label','Microphone transcription does not require a file');drop.innerHTML='<strong>Microphone transcription does not require a file</strong><small>Use Start Transcription below; Web Speech Recognition cannot accept arbitrary audio files</small>';}
  else if(tool.category==='video-audio'||tool.category==='video-gif'){drop.classList.remove('disabled');drop.setAttribute('aria-label','Choose or drop a video file');drop.innerHTML='<strong>Drop a local video here, or click to browse</strong><small>MP4 · WebM · MOV where supported — decoded in your browser</small>';}
  else if(tool.category==='image'||tool.category==='svg'){drop.classList.remove('disabled');drop.setAttribute('aria-label','Choose or drop an image');drop.innerHTML='<strong>Drop an image here, or click to browse</strong><small>Processed in browser memory; original file is not changed</small>';}
  else {drop.classList.remove('disabled');drop.setAttribute('aria-label','Choose or drop an audio file');drop.innerHTML='<strong>Drop audio here, or click to browse</strong><small>MP3 · WAV · OGG · FLAC · M4A · AAC where supported — local processing only</small>';}
}
function updateActionLabels(){
  var go=$('btnGo'),prev=$('btnPrev');if(!go)return;
  if(tool.category==='screen')go.textContent=recorder&&recorder.state!=='inactive'?'Stop & Download Recording':'Start Screen Recording';
  else if(tool.category==='speech')go.textContent='Download Transcript';
  else if(tool.category==='tts')go.textContent='Speak & Download Script';
  else if(tool.category==='video-gif')go.textContent='Create & Download GIF';
  else if(tool.category==='image'||tool.category==='svg')go.textContent='Process & Download Image';
  else go.textContent='Process & Download';
  if(prev){prev.textContent=tool.category==='tts'?'Speak Preview':(tool.category==='image'||tool.category==='svg'?'Preview Result':'▶ Preview');prev.hidden=tool.category==='speech'||tool.category==='screen';}
}
function syncDurationControls(){
  if(!audioData)return;var duration=audioData.channels[0].length/audioData.sampleRate;
  (tool.params||[]).forEach(function(p){if(!p.duration)return;var el=$('p_'+p.id);if(!el)return;var max=p.id==='start'?Math.max(0,duration-0.01):duration;el.max=String(max);if(p.id==='end'&&Number(el.value)===Number(p.value))el.value=String(duration);if(Number(el.value)>max)el.value=String(max);el.dispatchEvent(new Event('input'));});
}
function updateTool(slug){
  var next=findTool(slug);if(!next)return;stopRecognition();stopPlayback();if(window.speechSynthesis)window.speechSynthesis.cancel();if(recorder&&recorder.state!=='inactive')stopRecording();tool=next;resetLoaded();buildControls();setStatus('Ready · local processing');
}
function audioFromBuffer(buffer){var channels=[];for(var c=0;c<buffer.numberOfChannels;c++)channels.push(new Float32Array(buffer.getChannelData(c)));return{channels:channels,sampleRate:buffer.sampleRate};}
function audioToBuffer(data,context){var b=context.createBuffer(data.channels.length,data.channels[0].length,data.sampleRate);for(var c=0;c<data.channels.length;c++)b.copyToChannel(data.channels[c],c);return b;}
var AC=null;
function getAudioContext(){var C=window.AudioContext||window.webkitAudioContext;if(!C)throw new Error('This browser does not provide the Web Audio API.');if(!AC)AC=new C();return AC;}
async function decodeAudioFile(file){var c=getAudioContext(),ab=await file.arrayBuffer();var buffer=await c.decodeAudioData(ab.slice(0));return audioFromBuffer(buffer);}
function stopPlayback(){if(sourceNode){try{sourceNode.onended=null;sourceNode.stop();}catch(_e){}sourceNode=null;}if(animationId)cancelAnimationFrame(animationId);animationId=0;}
function playAudio(data){stopPlayback();var c=getAudioContext();if(c.state==='suspended')c.resume();var b=audioToBuffer(data,c),s=c.createBufferSource();s.buffer=b;s.connect(c.destination);sourceNode=s;s.onended=function(){if(sourceNode===s)sourceNode=null;};s.start();}
function cloneAudio(a){return{channels:a.channels.map(function(c){return new Float32Array(c);}),sampleRate:a.sampleRate};}
function audioLength(a){return a.channels[0].length;}
function mapAudio(a,fn){return{channels:a.channels.map(function(ch){var out=new Float32Array(ch.length);for(var i=0;i<ch.length;i++)out[i]=fn(ch[i],i);return out;}),sampleRate:a.sampleRate};}
function resampleAudio(a,speed){var n=audioLength(a),outN=Math.max(1,Math.ceil(n/speed));return{sampleRate:a.sampleRate,channels:a.channels.map(function(ch){var out=new Float32Array(outN);for(var i=0;i<outN;i++){var pos=i*speed,k=Math.floor(pos),f=pos-k,a0=ch[Math.min(k,ch.length-1)],a1=ch[Math.min(k+1,ch.length-1)];out[i]=a0+(a1-a0)*f;}return out;})};}
function renderOffline(a,build,outputChannels,outputLength){
  var Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Offline)throw new Error('OfflineAudioContext is not supported in this browser.');
  var n=outputLength||audioLength(a),channels=outputChannels||a.channels.length;if(n<1)throw new Error('The selected clip is empty.');
  var oc=new Offline(channels,n,a.sampleRate),buffer=audioToBuffer(a,oc),source=oc.createBufferSource();source.buffer=buffer;var last=build(oc,source);if(last)last.connect(oc.destination);source.start(0);
  return oc.startRendering().then(function(rendered){return audioFromBuffer(rendered);});
}
function biquad(oc,type,frequency,q,gain){var f=oc.createBiquadFilter();f.type=type;f.frequency.value=clamp(frequency,10,oc.sampleRate*.45);f.Q.value=q||.707;f.gain.value=gain||0;return f;}
function runFilter(a,filters){return renderOffline(a,function(oc,source){var node=source;filters.forEach(function(spec){var f=biquad(oc,spec.type,spec.frequency,spec.q,spec.gain);node.connect(f);node=f;});return node;});}
function fadeAudio(a,fadeIn,fadeOut){var n=audioLength(a),fi=Math.min(n,Math.floor(fadeIn*a.sampleRate)),fo=Math.min(n,Math.floor(fadeOut*a.sampleRate));a.channels.forEach(function(ch){for(var i=0;i<fi;i++)ch[i]*=fi<=1?1:i/(fi-1);for(var j=0;j<fo;j++)ch[n-1-j]*=fo<=1?0:j/(fo-1);});return a;}
function sliceAudio(a,start,end){var n=audioLength(a),s=clamp(Math.floor(start*a.sampleRate),0,n),e=clamp(Math.floor(end*a.sampleRate),s,n);return{sampleRate:a.sampleRate,channels:a.channels.map(function(ch){return ch.slice(s,e);})};}
function feedbackReverb(a,wet,delayMs){var n=audioLength(a),sr=a.sampleRate,d1=Math.max(1,Math.floor(sr*delayMs/1000)),d2=Math.max(1,Math.floor(sr*delayMs*1.37/1000)),tail=Math.floor(sr*1.8),length=n+tail;
  return{sampleRate:sr,channels:a.channels.map(function(ch){var out=new Float32Array(length);for(var i=0;i<length;i++){var dry=i<n?ch[i]:0,echo1=i>=d1?out[i-d1]*.48:0,echo2=i>=d2?out[i-d2]*.27:0;out[i]=dry*(1-wet)+wet*(dry+echo1+echo2);}return out;})};
}
function gateAudio(a,thresholdDb){var threshold=Math.pow(10,thresholdDb/20),sr=a.sampleRate,n=audioLength(a),channels=a.channels.map(function(){return new Float32Array(n);}),env=0,gain=0,attack=1-Math.exp(-1/(sr*.004)),release=1-Math.exp(-1/(sr*.09)),decay=Math.exp(-1/(sr*.012));
  for(var i=0;i<n;i++){var level=0;for(var c=0;c<a.channels.length;c++)level=Math.max(level,Math.abs(a.channels[c][i]));env=level>env?level:env*decay;var target=env>=threshold?1:0;gain+=(target-gain)*(target>gain?attack:release);for(var j=0;j<a.channels.length;j++)channels[j][i]=a.channels[j][i]*gain;}
  return{sampleRate:sr,channels:channels};
}
async function tempoStretch(a,percent){
  var speed=percent/100,n=audioLength(a),sr=a.sampleRate,frame=1024,hop=512,search=96,step=8,expected=Math.max(1,Math.ceil(n/speed)),outLength=expected+frame;
  var output=a.channels.map(function(){return new Float32Array(outLength);}),norm=new Float32Array(outLength),ref=a.channels[0],frames=Math.ceil(n/(hop*speed))+2;
  for(var k=0;k<frames;k++){
    var nominal=Math.round(k*hop*speed);if(nominal>=n)break;var sourcePos=nominal,outPos=k*hop;
    if(k>0){var best=-Infinity;
      for(var d=-search;d<=search;d+=step){var pos=nominal+d;if(pos<0||pos+hop>=n||outPos+hop>=outLength)continue;var corr=0;for(var q=0;q<hop;q+=16){corr+=output[0][outPos+q]*ref[pos+q];}if(corr>best){best=corr;sourcePos=pos;}}
    }
    for(var i=0;i<frame&&outPos+i<outLength;i++){var src=sourcePos+i;if(src>=n)break;var win=.5-.5*Math.cos(2*Math.PI*(i+.5)/frame);for(var c=0;c<a.channels.length;c++)output[c][outPos+i]+=a.channels[c][src]*win;norm[outPos+i]+=win;}
    if(k%80===0)await pauseUI();
  }
  var finalLength=Math.max(1,expected);return{sampleRate:sr,channels:output.map(function(ch){var out=new Float32Array(finalLength);for(var i=0;i<finalLength;i++)out[i]=ch[i]/(norm[i]>.0001?norm[i]:1);return out;})};
}
async function processAudio(a,p){
  var slug=tool.slug,n=audioLength(a),sr=a.sampleRate,i;
  switch(slug){
    case 'boost-bass':return runFilter(a,[{type:'lowshelf',frequency:p.freq,q:.8,gain:p.gain}]);
    case 'make-8d-audio':{
      if(!(window.OfflineAudioContext||window.webkitOfflineAudioContext))throw new Error('OfflineAudioContext is unavailable.');
      return renderOffline(a,function(oc,source){var pan=oc.createStereoPanner(),osc=oc.createOscillator(),depth=oc.createGain();osc.frequency.value=p.rate;depth.gain.value=p.depth/100;osc.connect(depth);depth.connect(pan.pan);source.connect(pan);osc.start(0);return pan;},2,n);
    }
    case 'vocal-remover':{
      if(a.channels.length<2)throw new Error('Vocal removal needs a stereo (two-channel) source.');var left=a.channels[0],right=a.channels[1],out=new Float32Array(n);for(i=0;i<n;i++)out[i]=(left[i]-right[i])*.5;return{sampleRate:sr,channels:[new Float32Array(out),out]};
    }
    case 'volume-booster-600':return mapAudio(a,function(x){return x*p.gain/100;});
    case 'slowed-reverb-maker':return feedbackReverb(resampleAudio(a,p.speed),p.wet/100,p.delay);
    case 'pitch-shifter-studio':
    case 'nightcore-generator':{
      var speed=slug==='nightcore-generator'?p.speed:Math.pow(2,p.semitones/12),length=Math.max(1,Math.ceil(n/speed));return renderOffline(a,function(oc,source){source.playbackRate.value=speed;return source;},a.channels.length,length);
    }
    case 'reverse-audio-magic':return{sampleRate:sr,channels:a.channels.map(function(ch){return new Float32Array(ch).reverse();})};
    case 'audio-noise-cleaner':return gateAudio(await runFilter(a,[{type:'highpass',frequency:p.cutoff,q:.707,gain:0}]),p.threshold);
    case 'audio-trimmer-cutter':{
      if(p.end<=p.start)throw new Error('End time must be later than start time.');return fadeAudio(sliceAudio(a,p.start,p.end),.006,.006);
    }
    case 'mp3-to-wav-lossless':return cloneAudio(a);
    case 'lofi-hiphop-maker':{
      var levels=Math.pow(2,p.bits-1),factor=Math.max(1,Math.round(p.downsample));var crushed={sampleRate:sr,channels:a.channels.map(function(ch){var out=new Float32Array(ch.length),hold=0;for(var j=0;j<ch.length;j++){if(j%factor===0)hold=Math.round(ch[j]*levels)/levels;out[j]=hold;}return out;})};return runFilter(crushed,[{type:'lowpass',frequency:p.cutoff,q:.707,gain:0}]);
    }
    case 'ringtone-maker-iphone':{
      var duration=n/sr,start=clamp(p.start,0,Math.max(0,duration-.01)),end=Math.min(duration,start+Math.min(30,p.length));return fadeAudio(sliceAudio(a,start,end),p.fade,p.fade);
    }
    case 'tempo-speed-changer':return tempoStretch(a,p.tempo);
    case 'podcast-voice-enhancer':return runFilter(a,[{type:'highpass',frequency:p.highpass,q:.707,gain:0},{type:'peaking',frequency:2500,q:1,gain:p.presence}]);
    case 'audio-normalizer':{
      var peak=0;a.channels.forEach(function(ch){for(var j=0;j<ch.length;j++)peak=Math.max(peak,Math.abs(ch[j]));});if(peak===0)throw new Error('This file is silent.');var gain=Math.pow(10,p.ceiling/20)/peak;return mapAudio(a,function(x){return x*gain;});
    }
    default:return cloneAudio(a);
  }
}
function encodeWav(a){
  var channels=a.channels.length,n=a.channels[0].length,sr=a.sampleRate,block=channels*2,dataBytes=n*block;if(dataBytes>0x7ffff000)throw new Error('The WAV would exceed the browser file-size limit. Try a shorter clip.');
  var buffer=new ArrayBuffer(44+dataBytes),view=new DataView(buffer);function text(offset,s){for(var i=0;i<s.length;i++)view.setUint8(offset+i,s.charCodeAt(i));}
  text(0,'RIFF');view.setUint32(4,36+dataBytes,true);text(8,'WAVE');text(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,sr,true);view.setUint32(28,sr*block,true);view.setUint16(32,block,true);view.setUint16(34,16,true);text(36,'data');view.setUint32(40,dataBytes,true);
  var offset=44;for(var i=0;i<n;i++){for(var c=0;c<channels;c++){var sample=clamp(a.channels[c][i],-1,1),dither=Math.random()-Math.random(),q=clamp(Math.round((sample<0?sample*32768:sample*32767)+dither),-32768,32767);view.setInt16(offset,q,true);offset+=2;}}
  return new Blob([buffer],{type:'audio/wav'});
}
async function waitImage(file){
  if(window.createImageBitmap){try{return await createImageBitmap(file);}catch(_e){}}
  return new Promise(function(resolve,reject){var img=new Image(),url=URL.createObjectURL(file);img.onload=function(){URL.revokeObjectURL(url);resolve(img);};img.onerror=function(){URL.revokeObjectURL(url);reject(new Error('The browser could not decode this image.'));};img.src=url;});
}
async function loadImage(file){
  currentFile=file;setStatus('Opening image locally…');var src=await waitImage(file),w=src.width||src.naturalWidth,h=src.height||src.naturalHeight;if(!w||!h)throw new Error('The image has no readable dimensions.');
  if(imageSource&&imageSource.close){try{imageSource.close();}catch(_e){}}
  imageSource=src;var scale=Math.min(1,Math.sqrt(MAX_IMAGE_PIXELS/(w*h)));imageWidth=Math.max(1,Math.round(w*scale));imageHeight=Math.max(1,Math.round(h*scale));
  cv.classList.add('image-preview');cv.width=imageWidth;cv.height=imageHeight;cv.style.height='auto';ctx.clearRect(0,0,imageWidth,imageHeight);ctx.drawImage(src,0,0,imageWidth,imageHeight);imageOriginal=ctx.getImageData(0,0,imageWidth,imageHeight);
  var downscaled=scale<1?' · preview scaled to '+imageWidth+'×'+imageHeight:'';setStatus(file.name+' · '+w+'×'+h+downscaled+' · 0 bytes uploaded');
}
function smoothFileEvent(target,event){return new Promise(function(resolve,reject){var done=false;function ok(){if(done)return;done=true;cleanup();resolve();}function bad(){if(done)return;done=true;cleanup();reject(new Error('Could not load this local media file.'));}function cleanup(){target.removeEventListener(event,ok);target.removeEventListener('error',bad);}target.addEventListener(event,ok,{once:true});target.addEventListener('error',bad,{once:true});setTimeout(function(){if(target.readyState>=2||target.videoWidth)ok();},0);});}
async function loadVideo(file){
  currentFile=file;if(videoUrl)URL.revokeObjectURL(videoUrl);videoUrl=URL.createObjectURL(file);var video=document.createElement('video');video.preload='auto';video.muted=true;video.playsInline=true;video.src=videoUrl;await smoothFileEvent(video,'loadeddata');videoMeta={width:video.videoWidth,height:video.videoHeight,duration:video.duration};
  if(video.videoWidth&&video.videoHeight){var sc=Math.min(1,480/video.videoWidth);cv.classList.add('image-preview');cv.width=Math.max(1,Math.round(video.videoWidth*sc));cv.height=Math.max(1,Math.round(video.videoHeight*sc));cv.style.height='auto';ctx.drawImage(video,0,0,cv.width,cv.height);}
  setStatus(file.name+' · '+(isFinite(video.duration)?video.duration.toFixed(1)+' s':'duration unknown')+' · local video');video.pause();video.removeAttribute('src');video.load();
}
async function loadFile(file){
  if(!file)return;clearPreviewOutput();try{
    if(tool.category==='tts'){
      currentFile=file;var text=await file.text();var area=$('ttsText');if(area)area.value=text.slice(0,5000);setStatus('Loaded script · '+Math.min(text.length,5000)+' characters · local');return;
    }
    if(tool.category==='image'||tool.category==='svg'){if(!file.type.startsWith('image/')&&!/\.svg$/i.test(file.name))throw new Error('Choose an image file.');await loadImage(file);return;}
    if(tool.category==='video-gif'||tool.category==='video-audio'){if(!file.type.startsWith('video/')&&!/\.(mp4|webm|mov|m4v)$/i.test(file.name))throw new Error('Choose a video file.');await loadVideo(file);return;}
    if(tool.category==='speech'){setStatus('Microphone transcription does not use selected audio files. Press Start Transcription.');return;}
    if(tool.category==='screen'){setStatus('A file is not required. Use Start Screen Recording and choose a display source.');return;}
    setStatus('Decoding '+file.name+' locally…');currentFile=file;audioData=await decodeAudioFile(file);drawWave(audioData);syncDurationControls();setStatus(file.name+' · '+(audioLength(audioData)/audioData.sampleRate).toFixed(1)+' s · '+audioData.channels.length+' ch · '+audioData.sampleRate+' Hz · 0 bytes uploaded');
  }catch(e){setStatus('Error: '+(e&&e.message?e.message:'Could not load file.'));console.error(e);}
}
function canvasBlob(canvas,mime,quality){return new Promise(function(resolve){canvas.toBlob(function(blob){resolve(blob);},mime,quality);});}
async function processImage(){
  if(!imageOriginal)throw new Error('Choose an image first.');var w=imageWidth,h=imageHeight,source=imageOriginal.data,outData=new ImageData(new Uint8ClampedArray(source),w,h);
  if(tool.slug==='image-enhancer'){
    var contrast=Number(vals.contrast||100)/100,sharp=Number(vals.sharpness||0),data=outData.data;
    for(var y=0;y<h;y++){for(var x=0;x<w;x++){var idx=(y*w+x)*4,left=(y*w+Math.max(0,x-1))*4,right=(y*w+Math.min(w-1,x+1))*4,up=(Math.max(0,y-1)*w+x)*4,down=(Math.min(h-1,y+1)*w+x)*4;
      for(var c=0;c<3;c++){var original=source[idx+c],blur=(original+source[left+c]+source[right+c]+source[up+c]+source[down+c])/5,high=original+sharp*(original-blur);data[idx+c]=clamp(128+(high-128)*contrast,0,255);}}
      if(y%48===0)await pauseUI();
    }
  } else if(tool.slug==='remove-background-image'){
    var pixels=w*h,threshold=Number(vals.tolerance||52),d=outData.data,visited=new Uint8Array(pixels),queue=new Uint32Array(pixels),head=0,tail=0;
    var patch=Math.max(1,Math.min(8,Math.floor(Math.min(w,h)/40))),sum=[0,0,0],count=0;
    [[0,0],[Math.max(0,w-patch),0],[0,Math.max(0,h-patch)],[Math.max(0,w-patch),Math.max(0,h-patch)]].forEach(function(pos){for(var yy=pos[1];yy<Math.min(h,pos[1]+patch);yy++)for(var xx=pos[0];xx<Math.min(w,pos[0]+patch);xx++){var ix=(yy*w+xx)*4;sum[0]+=source[ix];sum[1]+=source[ix+1];sum[2]+=source[ix+2];count++;}});
    var bg=[sum[0]/count,sum[1]/count,sum[2]/count],limit=threshold*threshold*3;
    function eligible(index){var q=index*4,dr=source[q]-bg[0],dg=source[q+1]-bg[1],db=source[q+2]-bg[2];return dr*dr+dg*dg+db*db<=limit;}
    function enqueue(index){if(index<0||index>=pixels||visited[index]||!eligible(index))return;visited[index]=1;queue[tail++]=index;}
    for(var x=0;x<w;x++){enqueue(x);enqueue((h-1)*w+x);}for(var y=0;y<h;y++){enqueue(y*w);enqueue(y*w+w-1);}
    var chunk=0;while(head<tail){var point=queue[head++],px=point%w,py=(point-px)/w;d[point*4+3]=0;if(px>0)enqueue(point-1);if(px+1<w)enqueue(point+1);if(py>0)enqueue(point-w);if(py+1<h)enqueue(point+w);if(++chunk%50000===0)await pauseUI();}
  } else {throw new Error('This image operation is not available for the selected route.');}
  cv.width=w;cv.height=h;cv.classList.add('image-preview');cv.style.height='auto';ctx.putImageData(outData,0,0);return await canvasBlob(cv,'image/png');
}
async function processCompressor(){
  if(!imageOriginal)throw new Error('Choose an image first.');var format=vals.format||'image/webp',quality=Number(vals.quality||82)/100;cv.width=imageWidth;cv.height=imageHeight;cv.classList.add('image-preview');cv.style.height='auto';ctx.clearRect(0,0,imageWidth,imageHeight);
  if(format==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,imageWidth,imageHeight);}ctx.drawImage(imageSource,0,0,imageWidth,imageHeight);return await canvasBlob(cv,format,quality);
}
async function processSvg(){
  if(!imageSource)throw new Error('Choose an SVG file first.');var scale=Number(vals.scale||2),max=Math.sqrt(24000000/(imageWidth*imageHeight));scale=Math.min(scale,max);var w=Math.max(1,Math.floor(imageWidth*scale)),h=Math.max(1,Math.floor(imageHeight*scale)),out=document.createElement('canvas');out.width=w;out.height=h;var c=out.getContext('2d');c.drawImage(imageSource,0,0,w,h);cv.width=Math.min(w,1600);cv.height=Math.max(1,Math.round(h*(cv.width/w)));cv.classList.add('image-preview');cv.style.height='auto';ctx.drawImage(out,0,0,cv.width,cv.height);return await canvasBlob(out,'image/png');
}
function glyphText(s){return String(s||'').trim();}
function speakText(){
  var text=glyphText(($('ttsText')||{}).value);if(!text)throw new Error('Enter text to speak.');if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)throw new Error('Speech synthesis is not supported in this browser.');
  window.speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(text),voiceSel=$('ttsVoice'),index=voiceSel&&voiceSel.value!==''?Number(voiceSel.value):-1;u.rate=Number(vals.rate||1);u.pitch=Number(vals.pitch||1);if(index>=0&&ttsVoices[index])u.voice=ttsVoices[index];window.speechSynthesis.speak(u);return text;
}
function startRecognition(){
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){setStatus('SpeechRecognition is not available in this browser.');return;}
  if(recognition)return;try{recognition=new SR();recognition.lang=vals.language||'en-US';recognition.continuous=true;recognition.interimResults=true;recognition.onresult=function(event){var interim='';for(var i=event.resultIndex;i<event.results.length;i++){var part=event.results[i][0].transcript;if(event.results[i].isFinal)transcriptText+=part+' ';else interim+=part;}var area=$('transcript');if(area)area.value=transcriptText+interim;};recognition.onerror=function(event){setStatus('Speech recognition: '+event.error);};recognition.onend=function(){recognition=null;setStatus('Listening stopped · transcript remains editable');};recognition.start();setStatus('Listening · speak clearly into your microphone');}catch(e){recognition=null;setStatus('Could not start microphone recognition: '+e.message);}
}
function stopRecognition(){if(recognition){try{recognition.stop();}catch(_e){}recognition=null;}}
function supportedRecorderMime(){if(!window.MediaRecorder||!MediaRecorder.isTypeSupported)return '';var choices=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];for(var i=0;i<choices.length;i++)if(MediaRecorder.isTypeSupported(choices[i]))return choices[i];return '';}
async function startScreenRecording(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia)throw new Error('Screen capture is not supported here. Use a secure HTTPS browser with display-capture permission.');
  if(!window.MediaRecorder)throw new Error('MediaRecorder is not available in this browser.');
  var stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});recordingStream=stream;recordingChunks=[];var options={videoBitsPerSecond:Math.round(Number(vals.bitrate||6)*1000000)},mime=supportedRecorderMime();if(mime)options.mimeType=mime;
  recorder=new MediaRecorder(stream,options);recorder.ondataavailable=function(event){if(event.data&&event.data.size)recordingChunks.push(event.data);};recorder.onerror=function(event){setStatus('Recorder error: '+(event.error&&event.error.message||'unknown error'));};
  recorder.onstop=function(){var type=recorder&&recorder.mimeType||mime||'video/webm',blob=new Blob(recordingChunks,{type:type});downloadBlob(blob,'mileymusic-screen-recording.'+extensionForMime(type));if(recordingStream)recordingStream.getTracks().forEach(function(track){track.stop();});recordingStream=null;recordingChunks=[];recorder=null;recordingStopHandler=null;updateActionLabels();setStatus('Recording downloaded · '+(blob.size/1048576).toFixed(2)+' MB · local');};
  recordingStopHandler=function(){if(recorder&&recorder.state!=='inactive')recorder.stop();};stream.getVideoTracks().forEach(function(track){track.addEventListener('ended',function(){if(recordingStopHandler)recordingStopHandler();},{once:true});});recorder.start(1000);updateActionLabels();setStatus('Recording screen · click Stop & Download Recording when finished');
}
function stopRecording(){if(recorder&&recorder.state!=='inactive'){setStatus('Finalizing local recording…');recorder.stop();}}
function waitForVideo(video,eventName){return new Promise(function(resolve,reject){if((eventName==='loadeddata'&&video.readyState>=2)||(eventName==='loadedmetadata'&&video.videoWidth)){resolve();return;}function ok(){cleanup();resolve();}function bad(){cleanup();reject(new Error('The browser could not decode this video.'));}function cleanup(){video.removeEventListener(eventName,ok);video.removeEventListener('error',bad);}video.addEventListener(eventName,ok,{once:true});video.addEventListener('error',bad,{once:true});video.load();});}
function seekVideo(video,time){return new Promise(function(resolve,reject){if(Math.abs(video.currentTime-time)<.005){resolve();return;}function ok(){cleanup();resolve();}function bad(){cleanup();reject(new Error('Could not seek to a video frame.'));}function cleanup(){video.removeEventListener('seeked',ok);video.removeEventListener('error',bad);}video.addEventListener('seeked',ok,{once:true});video.addEventListener('error',bad,{once:true});video.currentTime=time;});}
function videoElementFor(file){var v=document.createElement('video');v.preload='auto';v.muted=true;v.playsInline=true;v.src=URL.createObjectURL(file);return v;}
async function extractVideoAudio(file){
  if(!window.MediaRecorder)throw new Error('This browser cannot record the decoded video audio stream.');var v=videoElementFor(file),url=v.src,c=getAudioContext(),source=null,gain=null,dest=null,mr=null,chunks=[];v.muted=false;
  try{
    await waitForVideo(v,'loadeddata');if(!isFinite(v.duration)||v.duration<=0)throw new Error('Video duration is unavailable.');if(c.state==='suspended')await c.resume();source=c.createMediaElementSource(v);dest=c.createMediaStreamDestination();gain=c.createGain();gain.gain.value=0;source.connect(dest);source.connect(gain);gain.connect(c.destination);
    var mime='';if(MediaRecorder.isTypeSupported){if(MediaRecorder.isTypeSupported('audio/webm;codecs=opus'))mime='audio/webm;codecs=opus';else if(MediaRecorder.isTypeSupported('audio/webm'))mime='audio/webm';else if(MediaRecorder.isTypeSupported('audio/mp4'))mime='audio/mp4';}
    mr=mime?new MediaRecorder(dest.stream,{mimeType:mime}):new MediaRecorder(dest.stream);var stopped=new Promise(function(resolve,reject){mr.ondataavailable=function(e){if(e.data&&e.data.size)chunks.push(e.data);};mr.onerror=function(){reject(new Error('The browser could not capture this video audio track.'));};mr.onstop=resolve;});mr.start(500);v.currentTime=0;await v.play();setStatus('Extracting audio at local playback speed…');await new Promise(function(resolve,reject){v.onended=resolve;v.onerror=function(){reject(new Error('Video playback failed during extraction.'));};});if(mr.state!=='inactive')mr.stop();await stopped;
    if(!chunks.length)throw new Error('No audio stream was captured. The video may have no supported audio track.');var blob=new Blob(chunks,{type:mr.mimeType||mime||'audio/webm'}),buffer=await c.decodeAudioData((await blob.arrayBuffer()).slice(0));return audioFromBuffer(buffer);
  } finally {try{v.pause();}catch(_e){}if(source)try{source.disconnect();}catch(_e){}if(gain)try{gain.disconnect();}catch(_e){}if(dest)dest.stream.getTracks().forEach(function(t){t.stop();});URL.revokeObjectURL(url);}
}
function ByteWriter(initial){this.buffer=new Uint8Array(initial||1024);this.length=0;}
ByteWriter.prototype.push=function(value){if(this.length>=this.buffer.length){var bigger=new Uint8Array(this.buffer.length*2);bigger.set(this.buffer);this.buffer=bigger;}this.buffer[this.length++]=value&255;};
ByteWriter.prototype.write=function(bytes){for(var i=0;i<bytes.length;i++)this.push(bytes[i]);};
ByteWriter.prototype.word=function(value){this.push(value);this.push(value>>8);};
ByteWriter.prototype.asUint8=function(){return this.buffer.slice(0,this.length);};
function lzwEncode(indices){
  var clear=256,end=257,next=258,size=9,dict=new Map(),bytes=new ByteWriter(Math.max(1024,indices.length)),acc=0,bits=0;
  function emit(code){acc|=code<<bits;bits+=size;while(bits>=8){bytes.push(acc&255);acc>>>=8;bits-=8;}}
  emit(clear);if(!indices.length){emit(end);if(bits)bytes.push(acc&255);return bytes.asUint8();}
  var prefix=indices[0];for(var i=1;i<indices.length;i++){var k=indices[i],key=prefix*256+k;if(dict.has(key)){prefix=dict.get(key);}else{emit(prefix);if(next<4096){dict.set(key,next++);if(next>(1<<size)&&size<12)size++;}else{emit(clear);dict.clear();next=258;size=9;}prefix=k;}}
  emit(prefix);emit(end);if(bits)bytes.push(acc&255);return bytes.asUint8();
}
function gifPalette(writer){for(var i=0;i<256;i++){var r=(i>>5)&7,g=(i>>2)&7,b=i&3;writer.push(Math.round(r*255/7));writer.push(Math.round(g*255/7));writer.push(Math.round(b*255/3));}}
function encodeGif(width,height,frames,fps){
  var out=new ByteWriter(8192);function text(s){for(var i=0;i<s.length;i++)out.push(s.charCodeAt(i));}text('GIF89a');out.word(width);out.word(height);out.push(0xF7);out.push(0);out.push(0);gifPalette(out);
  text('!\xFF\x0BNETSCAPE2.0\x03\x01');out.word(0);out.push(0);var delay=Math.max(2,Math.round(100/fps));
  frames.forEach(function(frame){out.push(0x21);out.push(0xF9);out.push(4);out.push(0);out.word(delay);out.push(0);out.push(0);out.push(0x2C);out.word(0);out.word(0);out.word(width);out.word(height);out.push(0);out.push(8);var compressed=lzwEncode(frame);for(var offset=0;offset<compressed.length;){var size=Math.min(255,compressed.length-offset);out.push(size);for(var j=0;j<size;j++)out.push(compressed[offset+j]);offset+=size;}out.push(0);});out.push(0x3B);return out.asUint8();
}
async function makeGif(file){
  if(!file)throw new Error('Choose a video file first.');var v=videoElementFor(file),url=v.src,frames=[];
  try{
    await waitForVideo(v,'loadeddata');var duration=Number(vals.duration||5),fps=Number(vals.fps||8),width=Number(vals.width||480);if(!isFinite(v.duration)||v.duration<=0)throw new Error('Video duration is unavailable.');duration=Math.min(duration,v.duration);var count=Math.max(1,Math.min(100,Math.ceil(duration*fps))),scale=Math.min(1,width/v.videoWidth),w=Math.max(1,Math.round(v.videoWidth*scale)),h=Math.max(1,Math.round(v.videoHeight*scale));if(w*h>700000)scale=Math.sqrt(700000/(w*h)),w=Math.max(1,Math.floor(v.videoWidth*scale)),h=Math.max(1,Math.floor(v.videoHeight*scale));
    var frameCanvas=document.createElement('canvas');frameCanvas.width=w;frameCanvas.height=h;var fctx=frameCanvas.getContext('2d',{willReadFrequently:true});
    for(var i=0;i<count;i++){var time=Math.min(Math.max(0,v.duration-.02),i/fps);await seekVideo(v,time);fctx.drawImage(v,0,0,w,h);var rgba=fctx.getImageData(0,0,w,h).data,indexed=new Uint8Array(w*h);for(var p=0;p<indexed.length;p++){var q=p*4;indexed[p]=((rgba[q]>>5)<<5)|((rgba[q+1]>>5)<<2)|(rgba[q+2]>>6);}frames.push(indexed);if(i%3===0){setStatus('Sampling GIF frame '+(i+1)+' of '+count+'…');await pauseUI();}}
    var bytes=encodeGif(w,h,frames,fps);return new Blob([bytes],{type:'image/gif'});
  }finally{try{v.pause();}catch(_e){}URL.revokeObjectURL(url);}
}
async function previewResult(){
  try{
    if(tool.category==='tts'){speakText();setStatus('Speaking preview · browser voice engine');return;}
    if(tool.category==='image'){var blob=tool.slug==='image-compressor-webp'?await processCompressor():await processImage();clearPreviewOutput();var u=URL.createObjectURL(blob),out=$('previewOutput');previewUrl=u;var img=document.createElement('img');img.src=u;img.alt='Processed image preview';out.appendChild(img);setStatus('Image preview ready · '+(blob.size/1024).toFixed(1)+' KB');return;}
    if(tool.category==='svg'){var svgBlob=await processSvg();clearPreviewOutput();var svgUrl=URL.createObjectURL(svgBlob),svgOut=$('previewOutput');previewUrl=svgUrl;var svgImg=document.createElement('img');svgImg.src=svgUrl;svgImg.alt='Rasterized SVG preview';svgOut.appendChild(svgImg);setStatus('PNG preview ready · '+(svgBlob.size/1024).toFixed(1)+' KB');return;}
    if(tool.category==='video-gif'){var gif=await makeGif(currentFile);clearPreviewOutput();var gifUrl=URL.createObjectURL(gif),gifOut=$('previewOutput');previewUrl=gifUrl;var gifImg=document.createElement('img');gifImg.src=gifUrl;gifImg.alt='Animated GIF preview';gifOut.appendChild(gifImg);setStatus('GIF preview ready · '+(gif.size/1024).toFixed(1)+' KB');return;}
    if(tool.category==='video-audio'){var extracted=await extractVideoAudio(currentFile);drawWave(extracted);playAudio(extracted);setStatus('Extracted audio preview playing');return;}
    if(tool.category==='speech'||tool.category==='screen')return;
    if(!audioData)throw new Error('Choose an audio file first.');var processed=await processAudio(audioData,vals);drawWave(processed);playAudio(processed);setStatus('Preview playing · local processing');
  }catch(e){console.error(e);setStatus('Error: '+(e.message||e));}
}
async function processAndDownload(){
  try{
    if(tool.category==='screen'){if(recorder&&recorder.state!=='inactive'){stopRecording();return;}await startScreenRecording();return;}
    if(tool.category==='speech'){var transcript=($('transcript')||{}).value||transcriptText;if(!transcript.trim())throw new Error('Start transcription and capture speech, or enter transcript text first.');downloadBlob(new Blob([transcript],{type:'text/plain;charset=utf-8'}),cleanBaseName(currentFile&&currentFile.name||'transcript')+'-transcript.txt');setStatus('Transcript downloaded · '+transcript.length+' characters');return;}
    if(tool.category==='tts'){var script=speakText();downloadBlob(new Blob([script],{type:'text/plain;charset=utf-8'}),cleanBaseName(currentFile&&currentFile.name||'speech-script')+'.txt');setStatus('Speech queued · script downloaded as text (browser speech audio is not exposed as a file)');return;}
    if(tool.category==='image'){
      if(!imageOriginal)throw new Error('Choose an image first.');setStatus('Processing image in Canvas…');var imageBlob=tool.slug==='image-compressor-webp'?await processCompressor():await processImage();var fmt=tool.slug==='image-compressor-webp'?(vals.format||'image/webp'):'image/png';if(!imageBlob)throw new Error('This browser could not encode the image format.');downloadBlob(imageBlob,cleanBaseName(currentFile.name)+'-'+tool.slug+'.'+extensionForMime(imageBlob.type||fmt));setStatus('Image downloaded · '+(imageBlob.size/1024).toFixed(1)+' KB · local');return;
    }
    if(tool.category==='svg'){
      if(!imageSource)throw new Error('Choose an SVG file first.');setStatus('Rasterizing SVG to PNG…');var png=await processSvg();downloadBlob(png,cleanBaseName(currentFile.name)+'-2x.png');setStatus('PNG downloaded · '+(png.size/1024).toFixed(1)+' KB · local');return;
    }
    if(tool.category==='video-gif'){if(!currentFile)throw new Error('Choose a video file first.');setStatus('Sampling video frames…');var gif=await makeGif(currentFile);downloadBlob(gif,cleanBaseName(currentFile.name)+'.gif');setStatus('GIF downloaded · '+(gif.size/1048576).toFixed(2)+' MB · local');return;}
    if(tool.category==='video-audio'){if(!currentFile)throw new Error('Choose a video file first.');var extracted=await extractVideoAudio(currentFile);var wave=encodeWav(extracted);downloadBlob(wave,cleanBaseName(currentFile.name)+'-audio.wav');setStatus('Audio extracted and downloaded · '+(wave.size/1048576).toFixed(2)+' MB · local');return;}
    if(!audioData)throw new Error('Choose an audio file first.');setStatus('Processing '+tool.name+' locally…');await pauseUI();var result=await processAudio(audioData,vals);drawWave(result);var output=encodeWav(result);downloadBlob(output,cleanBaseName(currentFile&&currentFile.name||'audio')+'-'+tool.slug+'.wav');setStatus('Done · '+(output.size/1048576).toFixed(2)+' MB WAV · 0 bytes uploaded');
  }catch(e){console.error(e);setStatus('Error: '+(e.message||e));}
}

var toolSelect=$('toolSel');if(toolSelect)toolSelect.addEventListener('change',function(){updateTool(toolSelect.value);});
$('btnPrev').addEventListener('click',previewResult);$('btnStop').addEventListener('click',function(){stopPlayback();stopRecognition();if(window.speechSynthesis)window.speechSynthesis.cancel();if(recorder&&recorder.state!=='inactive')stopRecording();setStatus('Stopped');});$('btnGo').addEventListener('click',processAndDownload);
drop.addEventListener('click',function(){if(tool.category!=='screen'&&tool.category!=='speech')fileInput.click();});drop.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&tool.category!=='screen'&&tool.category!=='speech'){e.preventDefault();fileInput.click();}});
['dragenter','dragover'].forEach(function(type){drop.addEventListener(type,function(e){e.preventDefault();drop.classList.add('on');});});['dragleave','drop'].forEach(function(type){drop.addEventListener(type,function(){drop.classList.remove('on');});});drop.addEventListener('drop',function(e){e.preventDefault();var f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(f)loadFile(f);});fileInput.addEventListener('change',function(){if(fileInput.files&&fileInput.files[0])loadFile(fileInput.files[0]);});
window.addEventListener('resize',function(){if(imageSource)drawImagePreview();else if(audioData)drawWave(audioData);else paintPlaceholder();});
if(tool.category==='image'||tool.category==='svg'||tool.category==='video-gif'||tool.category==='video-audio'){paintPlaceholder();}else paintPlaceholder();buildControls();setStatus('Ready · local processing · 0 bytes uploaded');
})();`;

function sponsorScript() {
  const config = jsonSafe({ DIRECT_SMARTLINK_URL: CONFIG.DIRECT_SMARTLINK_URL });
  return '<script>(function(){var CONFIG=' + config + ';var handled=false;var events=["pointerdown","click","keydown","input","change","touchstart","drop"];function detach(){events.forEach(function(type){document.removeEventListener(type,fire,true);});}function fire(){if(handled)return;handled=true;var exists=false;try{exists=sessionStorage.getItem(\'ad_fired\')!==null;}catch(_e){}if(exists){detach();return;}try{window.open(CONFIG.DIRECT_SMARTLINK_URL,\'_blank\');}catch(_e){}try{sessionStorage.setItem(\'ad_fired\',\'true\');}catch(_e){}detach();}events.forEach(function(type){document.addEventListener(type,fire,{capture:true,passive:true});});})();</script>';
}

function shell(options) {
  const title = options.title, desc = options.desc, path = options.path, body = options.body;
  const canonical = BASE + path;
  const adScript = ADS_ENABLED ? '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + escapeHTML(CONFIG.ADSENSE_CLIENT_ID) + '" crossorigin="anonymous"></script>' : '';
  const ld = (options.ld || []).map(function (item) { return '<script type="application/ld+json">' + jsonSafe(item) + '</script>'; }).join("\n");
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + escapeHTML(title) + '</title><meta name="description" content="' + escapeHTML(desc) + '"><link rel="canonical" href="' + escapeHTML(canonical) + '">' +
    '<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large"><meta name="theme-color" content="#0a0b10">' +
    '<meta property="og:type" content="website"><meta property="og:site_name" content="' + escapeHTML(CONFIG.SITE_NAME) + '"><meta property="og:title" content="' + escapeHTML(title) + '"><meta property="og:description" content="' + escapeHTML(desc) + '"><meta property="og:url" content="' + escapeHTML(canonical) + '">' +
    '<meta name="twitter:card" content="summary"><meta name="twitter:title" content="' + escapeHTML(title) + '"><meta name="twitter:description" content="' + escapeHTML(desc) + '">' +
    '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Crect width=%2732%27 height=%2732%27 rx=%278%27 fill=%27%23a855f7%27/%3E%3Cpath d=%27M8 20V12m4 10V8m4 14V11m4 9V13m4 6v-4%27 stroke=%27white%27 stroke-width=%272.4%27 stroke-linecap=%27round%27/%3E%3C/svg%3E">' +
    ld + '<style>' + CSS + '</style>' + adScript + '</head><body>' +
    '<header class="top"><div class="wrap"><a class="logo" href="/">Miley<b>Music</b></a><nav><a href="/#tools">Tools</a><a href="/privacy">Privacy</a><a href="mailto:' + escapeHTML(CONFIG.CONTACT_EMAIL) + '">Contact</a></nav></div></header>' + body +
    '<footer><div class="wrap"><p>© ' + new Date().getUTCFullYear() + ' ' + escapeHTML(CONFIG.SITE_NAME) + ' · <a href="/">All tools</a> · <a href="/privacy">Privacy &amp; sponsor disclosure</a> · <a href="mailto:' + escapeHTML(CONFIG.CONTACT_EMAIL) + '">' + escapeHTML(CONFIG.CONTACT_EMAIL) + '</a></p><p>Media processing runs in your browser and is not uploaded to MileyMusic. Browser speech engines and configured ad partners may have separate privacy policies. A sponsor page may open once in a new tab on your first interaction.</p></div></footer>' +
    sponsorScript() + (options.extraScript || '') + '</body></html>';
}

function adBlock(slot) {
  if (!ADS_ENABLED) return '';
  return '<div class="ad"><ins class="adsbygoogle" style="display:block" data-ad-client="' + escapeHTML(CONFIG.ADSENSE_CLIENT_ID) + '" data-ad-slot="' + escapeHTML(slot) + '" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>';
}

function toolCards() {
  return TOOLS.map(function (t) { return '<a href="/' + escapeHTML(t.slug) + '"><b>' + escapeHTML(t.name) + '</b><span>' + escapeHTML(t.sub) + '</span></a>'; }).join('');
}

function renderPage(tool, modifier, routePath) {
  const isHub = !!tool.hub;
  const path = routePath || (isHub ? '/' : '/' + tool.slug + (modifier ? '-' + modifier.slug : ''));
  const heading = isHub ? 'Free Online Audio, Image & Speech Tools' : tool.name + (modifier ? ' ' + modifier.label : '');
  const title = isHub ? CONFIG.SITE_NAME + ' — ' + TOOLS.length + ' Free Online Media Tools' : heading + ' — Free & Private | ' + CONFIG.SITE_NAME;
  const desc = (isHub ? tool.sub + ' ' + TOOLS.length + ' browser-native tools for audio, image, speech and video.' : tool.sub + ' ' + (modifier ? modifier.paragraph(tool.name) : 'Free local processing with a custom workstation, technical guide and download controls.')).slice(0, 300);
  const faq = faqsFor(tool), theory = theoryFor(tool), steps = stepsFor(tool);
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: heading + ' | ' + CONFIG.SITE_NAME, url: BASE + path, description: desc, applicationCategory: 'MultimediaApplication', operatingSystem: 'Any modern web browser', browserRequirements: 'JavaScript; API and codec support varies by tool', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, featureList: isHub ? TOOLS.map(function (t) { return t.name; }) : [tool.spec, 'Local browser processing', 'No media upload endpoint', 'Automatic file download'], publisher: { '@type': 'Organization', name: CONFIG.SITE_NAME, url: BASE } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(function (item) { return { '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } }; }) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' }].concat(isHub ? [] : [{ '@type': 'ListItem', position: 2, name: tool.name, item: BASE + (tool.dynamic ? path : '/' + tool.slug) }]).concat(modifier ? [{ '@type': 'ListItem', position: isHub ? 2 : 3, name: modifier.label, item: BASE + path }] : []) }
  ];
  const badges = [tool.category === 'suite' ? '25 Media Tools' : tool.category.toUpperCase(), 'Browser-Native', 'Free to Use', tool.spec].map(function (b) { return '<span class="badge">' + escapeHTML(b) + '</span>'; }).join('');
  const selector = isHub ? '<label class="muted" for="toolSel">Choose a tool&nbsp; <select id="toolSel" aria-label="Choose a MileyMusic tool">' + TOOLS.map(function (t) { return '<option value="' + escapeHTML(t.slug) + '">' + escapeHTML(t.name) + '</option>'; }).join('') + '</select></label>' : '<h2>' + escapeHTML(tool.name) + ' workstation</h2>';
  const inputArea = '<div class="drop" id="drop" tabindex="0" role="button" aria-label="Choose a media file"><strong>Drop a supported file here, or click to browse</strong><small>Media is processed in the browser and is not uploaded to MileyMusic</small></div><input type="file" id="file" hidden accept="' + escapeHTML(tool.input || '') + '">';
  const workstation = '<section class="card" id="workstation" aria-label="Interactive media workstation"><div class="ws-top">' + selector + '<span class="badge" id="status" role="status" aria-live="polite">Ready · local processing</span></div>' + inputArea +
    '<canvas id="viz" height="180" aria-label="Media preview canvas"></canvas><div id="previewOutput" class="preview-output"></div><div id="specialControls" class="special"></div><div class="controls" id="controls"></div><div class="actions"><button class="btn" id="btnPrev" type="button">▶ Preview</button><button class="btn" id="btnStop" type="button">■ Stop</button><button class="btn primary" id="btnGo" type="button">Process &amp; Download</button></div><p class="note" id="toolNote">' + escapeHTML(tool.tip || '') + '</p><p class="note">Privacy note: media files stay in this tab. Browser SpeechRecognition and configured advertising providers may have separate data policies.</p></section>';
  const facts = '<ul class="facts"><li><b>Tool</b>' + escapeHTML(tool.name) + '</li><li><b>Processing</b>Browser APIs · local memory</li><li><b>Upload</b>0 media bytes sent by this app</li><li><b>Cost</b>Free · no account required</li><li><b>Output</b>' + escapeHTML(tool.category === 'image' ? 'PNG, WebP or JPEG' : tool.category === 'svg' ? 'High-DPI PNG' : tool.category === 'video-gif' ? 'Animated GIF' : tool.category === 'screen' ? 'WebM recording' : tool.category === 'speech' ? 'UTF-8 transcript' : tool.category === 'tts' ? 'Spoken preview + text script' : '16-bit PCM WAV') + '</li></ul>';
  const intro = '<section class="card" id="specification"><h2>Technical specification: ' + escapeHTML(tool.name) + '</h2><p><strong>In brief:</strong> ' + escapeHTML(tool.sub) + ' The workstation uses browser-native APIs, displays its controls on this page and creates the resulting file in local memory. No media upload service is used by MileyMusic.</p>' + facts + '<h3>How the processing pipeline works</h3><p>' + escapeHTML(tool.mech) + '</p><h3>Mathematical model and implementation details</h3><p>' + escapeHTML(tool.math) + '</p>' + theory.map(function (section) { return '<h3>' + escapeHTML(section[0]) + '</h3><p>' + escapeHTML(section[1]) + '</p>'; }).join('') + '<h3>Limits and interpretation</h3><p>Processing settings describe a transform, not a guarantee of a particular artistic result. Input codecs, device speed, sample rate, source quality, browser memory and output format all affect the final artifact. A digital operation can change measured samples or pixels, but it cannot recover detail absent from the source. Work from a copy, check the output at its real playback or display size, and use a dedicated editor when a task requires advanced restoration, multi-track mixing or semantic segmentation.</p></section>';
  const guide = '<section class="card" id="guide"><h2>Four-stage practical blueprint</h2>' + steps.map(function (step, i) { return '<h3>Stage ' + (i + 1) + ': ' + escapeHTML(step[0]) + '</h3><p>' + escapeHTML(step[1]) + '</p>'; }).join('') + '</section>';
  const compare = '<section class="card" id="comparison"><h2>Edge vs cloud converter comparison</h2><p>“0 ms” here means no media upload or server queue; local rendering itself still takes time. Privacy describes the media bytes handled by MileyMusic, not independent browser APIs or third-party ads.</p><div class="table-wrap"><table><thead><tr><th>Criterion</th><th>MileyMusic · browser edge</th><th>Server-side converters</th></tr></thead><tbody>' + COMPARISON.map(function (row) { return '<tr><td>' + escapeHTML(row[0]) + '</td><td>' + escapeHTML(row[1]) + '</td><td>' + escapeHTML(row[2]) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  const faqSection = '<section class="card" id="faq"><h2>Technical knowledge base and FAQs</h2>' + faq.map(function (item, i) { return '<details' + (i === 0 ? ' open' : '') + '><summary>' + escapeHTML(item.q) + '</summary><p>' + escapeHTML(item.a) + '</p></details>'; }).join('') + '</section>';
  const modifierIntro = modifier ? '<section class="card"><h2>' + escapeHTML(tool.name + ' ' + modifier.label) + ': practical notes</h2><p>' + escapeHTML(modifier.paragraph(tool.name)) + '</p></section>' : '';
  const related = isHub ? '' : '<section class="card"><h2>High-intent ways to use ' + escapeHTML(tool.name) + '</h2><div class="pills">' + MODIFIERS.map(function (m) { return '<a href="/' + escapeHTML(tool.slug + '-' + m.slug) + '">' + escapeHTML(tool.name + ' ' + m.label) + '</a>'; }).join('') + '</div></section>';
  const body = '<main class="wrap">' + adBlock(CONFIG.ADSENSE_SLOT_HEADER) + '<section class="hero"><h1>' + escapeHTML(heading) + '</h1><p class="sub">' + escapeHTML(tool.sub) + '</p><div class="badges">' + badges + '</div></section>' + workstation + modifierIntro + '<article>' + intro + guide + compare + faqSection + '</article>' + (isHub ? '<section class="card" id="tools"><h2>All ' + TOOLS.length + ' MileyMusic tools</h2><div class="grid">' + toolCards() + '</div></section>' : related) + adBlock(CONFIG.ADSENSE_SLOT_FOOTER) + '</main>';
  const clientTools = TOOLS.map(function (t) { return { slug: t.slug, name: t.name, category: t.category, input: t.input, params: t.params, tip: t.tip }; });
  if (tool.dynamic) clientTools.push({ slug: tool.slug, name: tool.name, category: 'audio', input: 'audio/*', params: [], tip: tool.tip || '' });
  const clientInit = { slug: isHub ? 'boost-bass' : tool.slug, dynamic: !!tool.dynamic };
  const script = '<script>' + CLIENT.replace('__CLIENT_TOOLS__', function () { return jsonSafe(clientTools); }).replace('__CLIENT_INIT__', function () { return jsonSafe(clientInit); }) + '</script>';
  return shell({ title: title, desc: desc, path: path, body: body, ld: ld, extraScript: script });
}

function renderPrivacy() {
  const privacyStages = [
    ['Page delivery and event handling', 'The Worker returns the HTML, stylesheet and client-side JavaScript for the requested page. The interaction handoff is registered as a small document-level listener; it checks sessionStorage once and does not cancel clicks, prevent file selection or block keyboard input. Media bytes are not included in page requests. The sponsor link may open in a separate tab on the first user interaction, and the ad_fired marker lasts for the current tab session.'],
    ['File selection and decode', 'When a user selects a local file, the browser exposes a File object to the page. Audio decoders create PCM buffers, Canvas decodes images into RGBA pixels, and video media elements decode supported frames locally. These decoded representations can be larger than the compressed source, which is why memory usage depends on duration, channel count, pixel dimensions and codec. No fetch, XMLHttpRequest or form submission sends those bytes to MileyMusic.'],
    ['Processing, permissions and browser providers', 'Audio filters and typed-array routines execute in the tab; image edits use Canvas ImageData; video capture and screen recording use browser media APIs. Microphone recognition is different: SpeechRecognition is a browser-provided service and its implementation may transmit recognition audio to the browser vendor. Display capture can include sensitive windows, so the browser asks the user to choose and approve the capture source. MileyMusic does not bypass those permission prompts or receive the resulting stream.'],
    ['Download and cleanup', 'A finished result is wrapped in a Blob and downloaded through a temporary object URL. The page revokes that URL after the browser has had time to begin the download. The user can close or refresh the page to release working buffers; the browser remains responsible for clearing its own media caches. Keep an original copy, verify the downloaded file, and avoid leaving a screen share or microphone session active after use.']
  ];
  const tech = theoryFor(HUB), faq = faqsFor(HUB);
  const technicalHTML = tech.map(function (section) { return '<h3>' + escapeHTML(section[0]) + '</h3><p>' + escapeHTML(section[1]) + '</p>'; }).join('');
  const stagesHTML = privacyStages.map(function (stage, i) { return '<h3>Stage ' + (i + 1) + ': ' + escapeHTML(stage[0]) + '</h3><p>' + escapeHTML(stage[1]) + '</p>'; }).join('');
  const faqHTML = faq.map(function (item, i) { return '<details' + (i === 0 ? ' open' : '') + '><summary>' + escapeHTML(item.q) + '</summary><p>' + escapeHTML(item.a) + '</p></details>'; }).join('');
  const body = '<main class="wrap"><section class="hero"><h1>Privacy &amp; Sponsor Disclosure</h1><p class="sub">How MileyMusic handles media, browser permissions, advertising and local downloads.</p></section>' +
    '<section class="card"><h2>Media processing</h2><p>Audio, image and video tools read files selected in your browser and process them in tab memory. MileyMusic does not provide a media-upload endpoint or store user media. The output is a local Blob download. Microphone transcription uses the browser Web Speech Recognition API; the browser or recognition provider may process audio under its own policy. Screen recording requires an explicit browser display-capture permission.</p><h2>Advertising and sponsor link</h2><p>On the first page interaction of a browsing session, a partner page may open in a new tab. MileyMusic records the sessionStorage key ad_fired so the handoff is attempted once per tab session. You can close the tab at any time. AdSense is not active while the publisher ID in the source remains a placeholder; when configured, advertising providers may use cookies or similar technologies under their own terms.</p><h2>Local storage and contact</h2><p>The tool uses sessionStorage only to remember the one-time sponsor handoff. No account is required. For questions, contact <a href="mailto:' + escapeHTML(CONFIG.CONTACT_EMAIL) + '">' + escapeHTML(CONFIG.CONTACT_EMAIL) + '</a>.</p></section>' +
    '<section class="card"><h2>Technical data lifecycle and browser media architecture</h2>' + technicalHTML + '<h3>Four-stage privacy workflow</h3>' + stagesHTML + '</section>' +
    '<section class="card" id="faq"><h2>Privacy and local-processing knowledge base</h2>' + faqHTML + '</section></main>';
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: CONFIG.SITE_NAME + ' Privacy & Sponsor Disclosure', url: BASE + '/privacy', applicationCategory: 'MultimediaApplication', operatingSystem: 'Any modern web browser', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(function (item) { return { '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } }; }) },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: BASE + '/' }, { '@type': 'ListItem', position: 2, name: 'Privacy & Sponsor Disclosure', item: BASE + '/privacy' }] }
  ];
  return shell({ title: 'Privacy & Sponsor Disclosure | ' + CONFIG.SITE_NAME, desc: 'MileyMusic privacy details for local media processing, browser speech, screen capture and advertising.', path: '/privacy', body: body, ld: ld });
}

function titleCaseSlug(path) {
  const acronyms = { mp3: 'MP3', wav: 'WAV', svg: 'SVG', webp: 'WebP', gif: 'GIF', png: 'PNG', jpeg: 'JPEG', jpg: 'JPG', '8d': '8D', ai: 'AI', tts: 'TTS' };
  let text = path.replace(/^\/+|\/+$/g, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return 'Media Tool';
  return text.split(' ').map(function (word) { const lower = word.toLowerCase(); return acronyms[lower] || lower.charAt(0).toUpperCase() + lower.slice(1); }).join(' ');
}
function dynamicTool(path) {
  const decoded = path.split('/').filter(Boolean).map(function (part) { try { return decodeURIComponent(part); } catch (_e) { return part; } }).join('-');
  const slug = decoded.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'custom-tool';
  const name = titleCaseSlug(path);
  return { dynamic: true, slug: slug, name: name, category: 'audio', input: 'audio/*', sub: 'A browser-native ' + name + ' page with an in-memory audio preview and WAV download workflow.', spec: 'Dynamic wildcard route · local PCM/WAV fallback', mech: 'This route is generated from the requested URL slug. Its title and technical guide adapt to that slug; because the slug does not match one of the 25 named processors, the workstation provides a safe local WAV decode-and-export fallback rather than claiming an undocumented effect. The selected audio remains in the tab and the source is not overwritten. Use a named MileyMusic tool when you need a specific transform such as bass filtering, image compression, transcription or video frame sampling.', math: 'The generic fallback preserves decoded sample order and sample rate: y_c[n] = x_c[n] for each channel c and sample index n. Encoding to 16-bit WAV applies a final quantization and dither step, so the container is lossless relative to its exported PCM samples but is not a bit-for-bit copy of an arbitrary compressed source. The route slug is normalized for display and metadata, while its canonical URL remains the requested path.', tip: 'Choose a named processor from the tool directory for a dedicated media effect.' };
}
function sitemap() {
  const date = new Date().toISOString().slice(0, 10), urls = [];
  function add(path, priority, frequency) { urls.push('<url><loc>' + escapeHTML(BASE + path) + '</loc><lastmod>' + date + '</lastmod><changefreq>' + frequency + '</changefreq><priority>' + priority + '</priority></url>'); }
  add('/', '1.0', 'weekly');add('/privacy', '0.2', 'yearly');
  TOOLS.forEach(function (tool) { add('/' + tool.slug, '0.9', 'weekly');MODIFIERS.forEach(function (mod) { add('/' + tool.slug + '-' + mod.slug, '0.7', 'monthly'); }); });
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.join('\n') + '\n</urlset>';
}

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'microphone=(self), camera=(), geolocation=(), display-capture=(self)',
  'x-frame-options': 'SAMEORIGIN'
};
function respond(body, contentType, status, cache) {
  const headers = new Headers(SECURITY_HEADERS);headers.set('content-type', contentType);headers.set('cache-control', cache || 'public, max-age=300, s-maxage=3600');
  return new Response(body, { status: status || 200, headers: headers });
}
function htmlResponse(body, status) { return respond(body, 'text/html; charset=utf-8', status || 200, 'public, max-age=300, s-maxage=3600'); }
function routeTool(pathname) {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (!clean) return { tool: HUB, modifier: null, path: '/' };
  const parts = clean.split('/');
  if (parts.length === 1) {
    const exact = TOOLS.find(function (t) { return t.slug === clean; });
    if (exact) return { tool: exact, modifier: null, path: '/' + clean };
    const byLength = TOOLS.slice().sort(function (a, b) { return b.slug.length - a.slug.length; });
    for (const candidate of byLength) {
      const prefix = candidate.slug + '-';
      if (clean.indexOf(prefix) === 0) {
        const suffix = clean.slice(prefix.length), modifier = MODIFIERS.find(function (m) { return m.slug === suffix; });
        if (modifier) return { tool: candidate, modifier: modifier, path: '/' + clean };
      }
    }
  }
  if (parts.length === 2) {
    const baseTool = TOOLS.find(function (t) { return t.slug === parts[0]; }), modifier = MODIFIERS.find(function (m) { return m.slug === parts[1]; });
    if (baseTool && modifier) return { tool: baseTool, modifier: modifier, path: '/' + clean };
  }
  return { tool: dynamicTool(pathname), modifier: null, path: pathname };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
    if (url.hostname === 'www.' + CONFIG.DOMAIN) return Response.redirect(BASE + url.pathname + url.search, 301);
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) return Response.redirect(url.origin + url.pathname.replace(/\/+$/, '') + url.search, 301);
    let response;
    if (url.pathname === '/robots.txt') response = respond('User-agent: *\nAllow: /\n\nSitemap: ' + BASE + '/sitemap.xml\n', 'text/plain; charset=utf-8');
    else if (url.pathname === '/sitemap.xml') response = respond(sitemap(), 'application/xml; charset=utf-8', 200, 'public, max-age=3600, s-maxage=86400');
    else if (url.pathname === '/ads.txt') response = respond(ADS_ENABLED ? 'google.com, ' + CONFIG.ADSENSE_CLIENT_ID.replace('ca-', '') + ', DIRECT, f08c47fec0942fa0\n' : '# AdSense publisher ID is not configured.\n', 'text/plain; charset=utf-8');
    else if (url.pathname === '/privacy') response = htmlResponse(renderPrivacy());
    else { const route = routeTool(url.pathname);response = htmlResponse(renderPage(route.tool, route.modifier, route.path)); }
    if (request.method === 'HEAD') return new Response(null, { status: response.status, headers: response.headers });
    return response;
  }
};
