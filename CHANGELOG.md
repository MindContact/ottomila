# Changelog

All notable changes to ottomila are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Synth:** `Synth`, a virtual analog polysynth laid out like the Roland
  JP-8000, in plain JavaScript. Oscillator 1 with super saw, triangle mod,
  noise, feedback oscillator, square with pulse-width modulation, saw and
  triangle; oscillator 2 with square, saw, triangle and noise, hard sync,
  ring and cross modulation; low-pass, band-pass and high-pass filter at 12
  or 24 dB per octave with resonance and key follow; ADSR envelopes for
  filter and amplifier, a pitch envelope, two LFOs; bass and treble, chorus,
  flanger or distortion, delay; up to 16 voices, or mono with legato and
  portamento.
- **Patches:** `defaultPatch`, ten factory presets (`PRESETS`,
  `presetPatch`).
- **Songs:** a text format with chords, accents and ties (`compileSong`) and
  a `Player` with one synth per part.
- **Worklet:** `createOttomilaNode`, an AudioWorklet with a song player and a
  live synth driven by messages.
- **Tracker device:** `ottomila/device`, the synth in Hexline's device
  interface.
- **Editor:** `ottomila/editor`, the patch editor for a host page, built with
  the control kit the host passes; with the device it makes the library a
  plugin for Hexline.
- A demo page with four songs, the presets on a keyboard and a few patch
  controls.
