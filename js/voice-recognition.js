/**
 * Miza: Quran AI - Arabic Voice Recognition & Speech-to-Text
 * Allows users to dictate queries and search verses by voice.
 */

class MizaVoiceRecognition {
  constructor() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = !!SpeechRecognition;
    this.recognition = this.supported ? new SpeechRecognition() : null;
    this.isListening = false;
    this.targetInput = null;

    if (this.supported) {
      this.recognition.lang = 'ar-SA'; // Arabic (Saudi Arabia) with broad dialect support
      this.recognition.continuous = false;
      this.recognition.interimResults = true;
    }
  }

  startListening(inputElement, onResultCallback, onStateCallback) {
    if (!this.supported) {
      alert("عذراً، متصفحك الحالي لا يدعم ميزة البحث الصوتي المباشر. يُرجى استخدام متصفح حديث مثل Chrome أو Edge أو Safari.");
      return;
    }

    if (this.isListening) {
      this.stopListening();
      return;
    }

    this.targetInput = inputElement;
    this.isListening = true;
    if (onStateCallback) onStateCallback('listening');

    this.recognition.onresult = (event) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        } else {
          interimTranscript += event.results[i][0].transcript;
        }
      }

      const text = finalTranscript || interimTranscript;
      if (this.targetInput) {
        this.targetInput.value = text;
      }

      if (finalTranscript && onResultCallback) {
        onResultCallback(finalTranscript);
      }
    };

    this.recognition.onerror = (event) => {
      console.warn("Speech recognition error:", event.error);
      this.isListening = false;
      if (onStateCallback) onStateCallback('error');
    };

    this.recognition.onend = () => {
      this.isListening = false;
      if (onStateCallback) onStateCallback('idle');
    };

    try {
      this.recognition.start();
    } catch (err) {
      console.warn("Could not start recognition:", err);
      this.isListening = false;
      if (onStateCallback) onStateCallback('idle');
    }
  }

  stopListening() {
    if (this.recognition && this.isListening) {
      this.recognition.stop();
      this.isListening = false;
    }
  }
}

window.MizaVoiceRecognition = MizaVoiceRecognition;
