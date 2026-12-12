export function donutGraphic(items, total) {
  if (!(total > 0)) return { markup: '', hasSmallSlices: false };
  let offset = 0;
  const markers = [];
  const arcs = items.map((item, index) => {
    const percentage = item.cents / total * 100;
    const midpoint = (offset + percentage / 2) / 100 * Math.PI * 2 - Math.PI / 2;
    if (percentage > 0 && percentage < 0.8) {
      markers.push(`<circle class="small-slice-marker chart-tone-${index}" cx="${90 + 86 * Math.cos(midpoint)}" cy="${90 + 86 * Math.sin(midpoint)}" r="2.5" aria-hidden="true"/>`);
    }
    const arc = `<circle class="donut-segment chart-tone-${index}" cx="90" cy="90" r="71" pathLength="100" fill="none" stroke-width="24" stroke-dasharray="${percentage} ${100 - percentage}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"/>`;
    offset += percentage;
    return arc;
  });
  return {
    markup: `<svg class="donut" viewBox="0 0 180 180" role="img" aria-label="Distribuição dos gastos por categoria. Valores completos na legenda abaixo."><circle cx="90" cy="90" r="71" fill="none" stroke="var(--surface)" stroke-width="24"/>${arcs.join('')}${markers.join('')}</svg>`,
    hasSmallSlices: markers.length > 0
  };
}

export function percentageLabel(percentage) {
  if (percentage > 0 && percentage < 0.1) return '< 0,1%';
  if (percentage > 99.9 && percentage < 100) return '> 99,9%';
  return `${percentage.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export function percentageDescription(percentage) {
  if (percentage > 0 && percentage < 0.1) return 'menos de 0,1 por cento';
  if (percentage > 99.9 && percentage < 100) return 'mais de 99,9 por cento';
  return `${percentage.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por cento`;
}
