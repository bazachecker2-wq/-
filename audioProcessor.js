
// This processor runs in a separate thread (AudioWorklet) to process audio data
// without blocking the main UI thread. This ensures low-latency and glitch-free
// audio capture, which is critical for real-time speech recognition.

/**
 * Converts a Float32Array of audio samples to a 16-bit PCM Int16Array.
 * The Gemini API expects audio in this format.
 * @param {Float32Array} input - The array of audio samples from -1.0 to 1.0.
 * @returns {Int16Array} - The array of audio samples from -32768 to 32767.
 */
const floatTo16BitPCM = (input) => {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    // Convert to 16-bit integer
    output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return output;
};

class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
  }

  /**
   * Called by the browser's audio engine to process audio blocks.
   * @param {Float32Array[][]} inputs - An array of inputs, each with an array of channels.
   * @returns {boolean} - Must return true to keep the processor alive.
   */
  process(inputs) {
    // We work with the first input and its first channel (mono).
    const inputChannel = inputs[0][0];

    if (inputChannel) {
      // Convert the audio data to the format required by the API.
      const pcm16 = floatTo16BitPCM(inputChannel);
      
      // Send the processed data back to the main thread.
      // The buffer is transferred, not copied, for maximum performance.
      this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
    }

    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);
