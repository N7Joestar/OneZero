const LEVEL_Y = { 1: 12, 0: 29, X: 20, C: 20 };

export function captureSample(samples, state, simulation) {
  const sample = {
    time: performance.now(),
    inputs: [...state.sw],
    leds: [...simulation.leds],
    clock: state.clock.level,
    psu: state.psu ? 1 : 0
  };
  const previous = samples[samples.length - 1];
  if (previous && JSON.stringify(previous.inputs) === JSON.stringify(sample.inputs) &&
      JSON.stringify(previous.leds) === JSON.stringify(sample.leds) && previous.clock === sample.clock && previous.psu === sample.psu) return;
  samples.push(sample);
  if (samples.length > 120) samples.splice(0, samples.length - 120);
}

export function renderAnalyzer(svg, samples, channels = []) {
  const visible = channels.length ? channels.slice(0, 8) : [
    { label: 'CLK', read: sample => sample.clock },
    { label: 'IN 1', read: sample => sample.inputs[0] },
    { label: 'IN 2', read: sample => sample.inputs[1] },
    { label: 'OUT 1', read: sample => sample.leds[0] }
  ];
  const rowHeight = 25;
  const plotX = 58;
  const plotWidth = 408;
  const width = 480;
  const height = Math.max(90, visible.length * rowHeight + 20);
  const count = Math.max(1, samples.length);
  const xFor = index => plotX + (count === 1 ? 0 : index * plotWidth / (count - 1));
  let content = '';
  visible.forEach((channel, channelIndex) => {
    const center = 18 + channelIndex * rowHeight;
    content += `<line x1="${plotX}" y1="${center + 4}" x2="${plotX + plotWidth}" y2="${center + 4}" stroke="var(--border)" stroke-dasharray="2 4"/>`;
    content += `<text x="3" y="${center + 3}" fill="var(--muted)" font-size="9">${channel.label}</text>`;
    if (samples.length) {
      const points = samples.map((sample, index) => {
        const value = channel.read(sample);
        return `${xFor(index)},${center + (LEVEL_Y[value] ?? LEVEL_Y.X) - 10}`;
      }).join(' ');
      content += `<polyline points="${points}" fill="none" stroke="${channel.color || 'var(--accent)'}" stroke-width="1.8" stroke-linejoin="round"/>`;
      samples.forEach((sample, index) => {
        const value = channel.read(sample);
        if (value === 'X' || value === 'C') content += `<circle cx="${xFor(index)}" cy="${center + 10}" r="2" fill="var(--warning)"/>`;
      });
    }
  });
  if (!samples.length) content = `<text x="${width / 2}" y="40" text-anchor="middle" fill="var(--muted)" font-size="11">Toggle an input or clock to capture a waveform.</text>`;
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.innerHTML = content;
}

export function resetAnalyzer(samples) { samples.length = 0; }
