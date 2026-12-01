function makeImpacts(context) {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 10379;
  for (let i = 0; i < samples.length; i++) {
    const age = (i / context.sampleRate) % .05;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grit = seed / 2147483648 - 1;
    const strike = Math.min(1, age * 570) * Math.exp(-age * 88);
    samples[i] = strike * (.37 * grit + .63 * Math.sin(age * 2 * Math.PI * 95));
  }
  return buffer;
}

export function createDrillAudio(getContext) {
  let active = null, impacts;

  function stop() {
    if (!active) return;
    const { context, output, motor, harmonic, contact, contactLevel } = active;
    active = null;
    const now = context.currentTime;
    output.gain.setTargetAtTime(0, now, .016);
    contactLevel.gain.setTargetAtTime(0, now, .012);
    for (const source of [motor, harmonic, contact]) source.stop(now + .085);
  }

  function setPower(power, cutting) {
    const context = getContext();
    if (!power || context?.state !== 'running') {
      stop();
      return;
    }
    const now = context.currentTime;
    if (!active) {
      impacts ??= makeImpacts(context);
      const output = context.createGain();
      const motor = context.createOscillator(), harmonic = context.createOscillator();
      const upper = context.createGain(), contactLevel = context.createGain();
      const contact = context.createBufferSource(), damp = context.createBiquadFilter();
      output.gain.value = contactLevel.gain.value = 0;
      upper.gain.value = .22;
      motor.type = 'triangle';
      motor.frequency.value = 172;
      harmonic.frequency.value = 416;
      contact.buffer = impacts;
      contact.loop = true;
      damp.type = 'lowpass';
      damp.frequency.value = 920;
      motor.connect(output);
      harmonic.connect(upper).connect(output);
      contact.connect(damp).connect(contactLevel).connect(context.destination);
      output.connect(context.destination);
      for (const source of [motor, harmonic, contact]) source.start(now);
      motor.onended = () => { for (const node of [motor, harmonic, contact, upper, damp, output, contactLevel]) node.disconnect(); };
      active = { context, output, motor, harmonic, contact, contactLevel, cutting: null };
    }
    if (active.cutting === cutting) return;
    active.cutting = cutting;
    active.motor.frequency.setTargetAtTime(cutting ? 312 : 510, now, .044);
    active.harmonic.frequency.setTargetAtTime(cutting ? 694 : 1060, now, .048);
    active.output.gain.setTargetAtTime(cutting ? .024 : .035, now, .017);
    active.contactLevel.gain.setTargetAtTime(cutting ? .21 : 0, now, .008);
  }

  return { setPower, stop };
}
